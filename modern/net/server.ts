"use strict";

import type { IncomingMessage, ServerResponse } from "node:http";
import type { NetConnectOpts } from "node:net";
import type { ConnectionOptions } from "node:tls";
import type {
  NpcBaselineRuntime,
  NpcRenderableEntry,
  NpcRuntimePersistRuntime,
  ScheduledNpcBuildOptionsRuntime,
  ScheduledNpcStepRuntime,
  ScheduledNpcStateRuntime,
  U6ScheduleTableRuntime
} from "./npc_runtime.ts";
import type {
  CriticalItemPolicyRuntime,
  PresenceRowRuntime,
  WorldClockRuntime,
  WorldInteractionLogRuntime,
  WorldSnapshotRuntime
} from "./server_runtime.ts";
import type {
  ServerCharacterRuntime,
  ServerTokenRuntime,
  ServerUserRuntime
} from "./server_account_runtime.ts";
import type {
  EmailDeliveryLogRuntime,
  EmailDeliveryMetaRuntime
} from "./email_runtime.ts";
import type { U6MapRuntime as U6MapRuntimeType } from "./world_map_runtime.ts";
import type { WorldObject, WorldObjectState, WorldObjectDeltas } from "./world_object_types.ts";
import type { ConversationSessionMapRuntime } from "./conversation_runtime_types.ts";
import type { U6FormationRuntime } from "../common/u6_creature_formation.ts";
import type { WorldObjectInteractionVerb, WorldRouteInteractionVerb } from "../common/world_interaction_contract.ts";

const { grantNpcItemRuntime }: typeof import("./npc_grant_runtime.ts") = require("./npc_grant_runtime.ts");
const { ServerStateStore, authoritativeStateHashRuntime }: typeof import("./server_state_store.ts") = require("./server_state_store.ts");
const { applyAvatarMoveRuntime, normalizeAvatarProgressRuntime, migrateLegacyAvatarRuntime, ownedCharacterRuntime, pushAvatarConsoleLineRuntime, rememberReceiptRuntime, u6GameHourRuntime }: typeof import("./avatar_runtime.ts") = require("./avatar_runtime.ts");
import type { AvatarProgressRuntime } from "./avatar_runtime.ts";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const nodeCrypto = require("node:crypto");
const net = require("node:net");
const tls = require("node:tls");
const {
  OBJ_COORD_USE_LOCXYZ,
  OBJ_COORD_USE_CONTAINED,
  OBJ_COORD_USE_INVEN,
  OBJ_COORD_USE_EQUIP,
  coordUseOfStatus,
  applyCanonicalWorldInteractionCommand,
  applyCanonicalDoorState,
  applyCanonicalWorldUse,
  applyCanonicalWorldUseKey
} = require("./world_interaction_bridge.ts");
const { u6EncumbranceRuntime, u6LookCanReadRuntime, u6ObjectWeightRuntime }: typeof import("../common/u6_object_stats.ts") = require("../common/u6_object_stats.ts");
const { WORLD_USE_MESSAGE, isWorldUseKeyTypeRuntime, isWorldUsePortedTypeRuntime, worldTrapLinesRuntime, worldUseMessageTextRuntime }: typeof import("../common/world_use_contract.ts") = require("../common/world_use_contract.ts");
const { U6_DEFAULT_ACTOR_STATS, U6_NPC_STATUS, u6ActorRespondsRuntime, u6ActorTakesTurnRuntime, u6DraggedUnderTurnRuntime, u6GetDexRuntime, u6GetIntRuntime, u6GetStrRuntime }: typeof import("../common/u6_actor_stats.ts") = require("../common/u6_actor_stats.ts");
const {
  U6_OBJ_STATUS_OWNED, U6_STOP_THIEF_KARMA, u6IsOkToGetRuntime, u6OnThiefScreenRuntime, u6TheftRuntime, u6TheftWitnessRuntime
}: typeof import("./theft_runtime.ts") = require("./theft_runtime.ts");
const { buildLegacyViewContextRuntime, shouldBlackoutTileRuntime }: typeof import("../client-web/ui/legacy_view_tile_runtime.ts") = require("../client-web/ui/legacy_view_tile_runtime.ts");
const {
  U6_ARREST_LINES, U6_ARREST_NO, U6_ARREST_YES, U6_GOTO_JAIL_LINES, U6_JAIL_DESK_AT, U6_JAIL_DOOR_AT, U6_JAIL_DOOR_LOCKED_FRAME,
  U6_JAIL_POSITION, U6_OBJ_JAIL_DESK, U6_OBJ_JAIL_DOOR, U6_RESIST_ARREST_LINES, u6ArrestAnswerRuntime, u6ArrestAsksRuntime, u6JailItemsRuntime
}: typeof import("../common/u6_arrest.ts") = require("../common/u6_arrest.ts");
const { u6SubKarmaRuntime, u6TalkAddKarmaRuntime }: typeof import("../common/u6_karma.ts") = require("../common/u6_karma.ts");
const {
  U6_ABOARD_TARGET_KEY, U6_DIR_INCR_X, U6_DIR_INCR_Y, U6_NO_WIND, U6_NOT_ABOARD_SHIP, U6_OBJ_DEED, U6_UNBOARD_STATUS,
  U6_BALLOON_INFLATED_FRAME, U6_BALLOON_ROOM_OFFSETS, U6_OBJ_BALLOON: U6_OBJ_INFLATED_BALLOON, u6MoverRuntime,
  U6_OBJ_SHIP, U6_SHIP_MIDDLE_FRAME_FIRST, U6_SHIP_STERN_FRAME_FIRST, u6LandCheckOffsetsRuntime, u6ShipFacingRuntime,
  u6ShipHeadStepRuntime, u6ShipPartsRuntime,
  u6BoardRuntime, u6UseRefusedAboardRuntime, u6VerbRefusedAboardRuntime, u6DirOfStepRuntime, u6IsBoardableBoatRuntime, u6UnboardObjectRuntime, u6VehicleDirRuntime, u6VehicleFrameAfterStepRuntime,
  u6VehicleStepDirRuntime, u6VehicleUseRuntime
}: typeof import("../common/u6_vehicle.ts") = require("../common/u6_vehicle.ts");
import type { U6VehicleRuntime } from "../common/u6_vehicle.ts";
const {
  U6_DRUNK_COUNTER_MASK, U6_HIC, u6DrunkStaggerRuntime, u6SoberHourRuntime, u6StepSqueezedRuntime
}: typeof import("../common/u6_step.ts") = require("../common/u6_step.ts");
const {
  U6_MOVE_ROUND_MS, u6MoveReadyAfterStepRuntime, u6MoveWaitMsRuntime, u6StepPaceMsRuntime, u6StepPointsRuntime, u6TerrainStepPointsRuntime
}: typeof import("../common/u6_move_points.ts") = require("../common/u6_move_points.ts");
const {
  U6_AI, U6_ALIGNMENT, U6_OBJ_CHAIR, U6_OBJ_GUARD, u6CreatureTalkRefusalRuntime, U6_OBJ_HORSE, U6_OBJ_HORSE_WITH_RIDER, U6_OBJ_SEAT_147,
  U6_OBJ_SILVER_SERPENT, U6_OBJ_TANGLE_VINE, U6_TWO_PART_BORN_FRAME, u6CreatureStatsRuntime, u6IsTwoPartAnimalRuntime, u6TwoPartRearRuntime, u6TwoPartStepRuntime
}: typeof import("../common/u6_creature.ts") = require("../common/u6_creature.ts");
const { u6ActorBlocksStepRuntime, u6CreatureCanStepRuntime }: typeof import("../common/u6_creature_step.ts") = require("../common/u6_creature_step.ts");
import type { U6StepObjectRuntime } from "../common/u6_creature_step.ts";
const { u6CreaturePossessionsRuntime, u6PickWeaponRuntime }: typeof import("../common/u6_creature_possessions.ts") = require("../common/u6_creature_possessions.ts");
const {
  CREATURE_ID_FIRST, U6_AREA_SIZE, createCreatureStoreRuntime, creatureBlockingCellsRuntime, creatureCellsRuntime, creatureViewRuntime, nearestPlayerRuntime,
  creatureFormationRuntime, hatchEggNowRuntime, refreshCreatureAreasRuntime, u6InPlayerAreaRuntime, remainsViewRuntime, runCreatureRoundRuntime, u6CreatureEggPortedRuntime, u6HueAndCryRuntime, u6ResistArrestRuntime,
  u6SlimeFramesRuntime, U6_OBJ_SLIME
}: typeof import("./creature_runtime.ts") = require("./creature_runtime.ts");
const { u6LooseHpCreatureRuntime, u6PlayerBlowRuntime }: typeof import("./combat_runtime.ts") = require("./combat_runtime.ts");
const { u6CreatureIdleRuntime, u6CreatureMinuteRuntime, u6CreatureStrRuntime }: typeof import("./creature_ailments_runtime.ts") = require("./creature_ailments_runtime.ts");
const { u6ConsoleLinesRuntime, u6CreatureBlowRuntime }: typeof import("./creature_combat_runtime.ts") = require("./creature_combat_runtime.ts");
const {
  U6_MONSTER_FLAG, U6_OBJ_AVATAR, U6_OBJ_FIRE_FIELD, u6AddExperienceRuntime, u6AmmunitionForRuntime, u6CombatRangeRuntime, u6MissileTileRuntime, u6ProtectionRuntime,
  u6MonsterFlagsRuntime, u6ReadiedWeaponsRuntime, u6WeaponRangeRuntime
}: typeof import("../common/u6_combat.ts") = require("../common/u6_combat.ts");
const { decompressU6LzwRuntime }: typeof import("../client-web/conversation/archive_runtime.ts") = require("../client-web/conversation/archive_runtime.ts");
const { decodeLookLzdEntriesRuntime }: typeof import("../client-web/assets/legacy_pixmap_runtime.ts") = require("../client-web/assets/legacy_pixmap_runtime.ts");
const { legacyLookupTileStringRuntime }: typeof import("../client-web/ui/legacy_text_runtime.ts") = require("../client-web/ui/legacy_text_runtime.ts");
import type { LegacyLookStringEntryRuntime } from "../client-web/assets/legacy_pixmap_runtime.ts";
import type { U6EmptyCellTargetRuntime, U6ObjectTargetRuntime } from "./combat_runtime.ts";
import type { CreatureEggRuntime, CreatureRemainsRuntime, CreatureHatchDepsRuntime, CreaturePlayerRuntime, ServerCreatureRuntime } from "./creature_runtime.ts";
import type { MissileCellRuntime } from "./combat_runtime.ts";
import type { U6CreatureWeaponRuntime, U6CreatureWorldRuntime, U6SeenActorRuntime } from "../common/u6_creature.ts";
import type { ChainActorRuntime, CreatureFoePlayerRuntime, CreatureFoeRuntime, CreatureMissileCellRuntime, SweptActorRuntime } from "./creature_combat_runtime.ts";
import type { U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
const { u6StatusMinuteRuntime }: typeof import("./status_minute_runtime.ts") = require("./status_minute_runtime.ts");
const { clockRngSeedRuntime, createOsiRandRuntime, serverRngSeedFromEnvRuntime }: typeof import("./server_rng_runtime.ts") = require("./server_rng_runtime.ts");

/** OSI_rand for every server-side roll a command makes; VM_SERVER_RNG_SEED makes it repeatable. */
const osiRand = createOsiRandRuntime(serverRngSeedFromEnvRuntime(process.env));
/** OSI_rand for the rolls the passing of time makes (see clockRngSeedRuntime). */
const clockOsiRand = createOsiRandRuntime(clockRngSeedRuntime(serverRngSeedFromEnvRuntime(process.env)));
const { u6ExplosionHitsRuntime, u6LooseHpRuntime, u6SeverityLineRuntime, u6SpringTrapRuntime }: typeof import("./trap_runtime.ts") = require("./trap_runtime.ts");
const {
  U6_OBJ_POWDER_KEG, U6_POWDER_FUSE_MINUTES, U6_POWDER_KEG_DAMAGE,
  u6AfterExplosionCellsRuntime, u6BlownDoorRuntime, u6PowderFuseStepRuntime, u6PowderKegUseRuntime
}: typeof import("./use_powder_keg_runtime.ts") = require("./use_powder_keg_runtime.ts");
const {
  U6_CANNON_DAMAGE, U6_CANNON_FIRE_TEXT, U6_OBJ_CANNON, u6CannonShotRuntime, u6LooseObjectHpRuntime
}: typeof import("./use_cannon_runtime.ts") = require("./use_cannon_runtime.ts");
const {
  U6_TILE_BOMB_EXPLOSION, U6_TILE_EXPLOSION, U6_TILE_GAS_EXPLOSION, U6_TILE_WEB, u6MissileFlightRuntime
}: typeof import("../common/u6_missiles.ts") = require("../common/u6_missiles.ts");
const {
  WORLD_EFFECTS_KEPT, WORLD_EFFECT_SIGHT, worldEffectPlaceRuntime
}: typeof import("../common/world_effects.ts") = require("../common/world_effects.ts");
const { U6_OBJ_BALLOON, U6_OBJ_BALLOON_PLANS, u6BalloonPlansUseRuntime }: typeof import("./use_balloon_plans_runtime.ts") = require("./use_balloon_plans_runtime.ts");
const { U6_OBJ_BELL, U6_OBJ_BELL_PULL }: typeof import("../common/u6_bell.ts") = require("../common/u6_bell.ts");
const { u6InstrumentSoundRuntime }: typeof import("../common/u6_instrument.ts") = require("../common/u6_instrument.ts");
const {
  U6_OBJ_BRITANNIAN_LENS, U6_OBJ_CODEX, U6_OBJ_GARGOYLE_LENS, U6_OBJ_VORTEX_CUBE, U6_VORTEX_BRITANNIAN_LENS_PLACE,
  U6_VORTEX_CODEX_PLACE, U6_VORTEX_CODEX_VANISHED_TEXT, U6_VORTEX_GARGOYLE_LENS_PLACE, u6VortexCubeWorksRuntime
}: typeof import("../common/u6_vortex_cube.ts") = require("../common/u6_vortex_cube.ts");
const { U6_OBJ_PEER_GEM }: typeof import("../common/u6_peer.ts") = require("../common/u6_peer.ts");
const { U6_CRYSTAL_BALL_INSTRUCTIONS, U6_CRYSTAL_BALL_LATITUDE_TEXT, U6_OBJ_CRYSTAL_BALL, u6CrystalBallHurtsRuntime }: typeof import("../common/u6_crystal_ball.ts") = require("../common/u6_crystal_ball.ts");
const { u6WindAtLevelRuntime, u6WindFromObjlistRuntime, u6WindStepRuntime }: typeof import("./wind_runtime.ts") = require("./wind_runtime.ts");
const {
  u6EquipmentLayoutRuntime, u6ReadyPlanRuntime, u6UnreadyPlanRuntime, u6WornMagicEffectRuntime, U6_OBJ_AMULET_OF_SUBMISSION, U6_OBJ_TORCH,
  U6_SLOT_LEFT_HAND, U6_SLOT_RIGHT_HAND
}: typeof import("../common/u6_equipment.ts") = require("../common/u6_equipment.ts");
const { isU6DigToolTypeRuntime, u6DigUseRuntime, U6_OBJ_DUG_HOLE }: typeof import("./use_dig_runtime.ts") = require("./use_dig_runtime.ts");
const {
  isU6RuneTypeRuntime, u6RuneUseRuntime, U6_GARGOYLE_EGG_CONTENTS, U6_GARGOYLE_EGG_RANGE, U6_MANTRA_MAX_CHARS,
  U6_OBJ_EGG, U6_OBJ_FORCE_FIELD, U6_OBJ_MOONSTONE
}: typeof import("./use_rune_runtime.ts") = require("./use_rune_runtime.ts");
const { u6MoonsRuntime }: typeof import("../common/u6_moons.ts") = require("../common/u6_moons.ts");
const {
  isU6MoonstoneBuriedRuntime, isU6MoonstoneBurialTileRuntime, u6MoongatesOpenRuntime, u6MoonstonesFromObjlistRuntime,
  U6_MOONGATE_FRAME, U6_OBJ_MOONGATE, U6_OBJ_RED_MOONGATE
}: typeof import("./moongate_runtime.ts") = require("./moongate_runtime.ts");
const { u6LevelChangeRuntime, u6StepTriggerRuntime, U6_OBJ_LADDER }: typeof import("./step_trigger_runtime.ts") = require("./step_trigger_runtime.ts");
const { u6DropHowManyCountRuntime, u6SplitStackAmountsRuntime }: typeof import("../common/u6_drop_quantity.ts") = require("../common/u6_drop_quantity.ts");
const { u6QuanTypeRuntime }: typeof import("../common/u6_object_constants.ts") = require("../common/u6_object_constants.ts");
const {
  U6_REVIVE_LINES, U6_REVIVE_POSITION, u6IsDeadRuntime, u6ReviveCoordUseRuntime, u6ReviveStatsRuntime
}: typeof import("./avatar_revive_runtime.ts") = require("./avatar_revive_runtime.ts");
const {
  U6_OBJ_SWAMP_BOOTS, u6TerrainDamageRuntime, u6TerrainDamageTileRuntime
}: typeof import("./terrain_damage_runtime.ts") = require("./terrain_damage_runtime.ts");
const {
  u6CellHasSurfaceRuntime, u6DropLandingRuntime, u6DropsIntoContainerRuntime
}: typeof import("./drop_landing_runtime.ts") = require("./drop_landing_runtime.ts");
const {
  U6_OBJ_STATUS_LIT, U6_TORCH_LIT_FRAME, isU6TorchTypeRuntime, u6LitTorchAmountRuntime, u6TorchUsePlanRuntime
}: typeof import("./use_torch_runtime.ts") = require("./use_torch_runtime.ts");
const { isU6PotionTypeRuntime, u6PotionUseRuntime, U6_POTION_PROMPT_TEXT }: typeof import("./use_potion_runtime.ts") = require("./use_potion_runtime.ts");
const {
  U6_OBJ_SILVER_HORN, U6_SILVER_HORN_DONE_TEXT, U6_SILVER_HORN_EGGS, U6_SILVER_HORN_EGG_QUAL, U6_SILVER_HORN_EGG_QUAN, U6_SILVER_HORN_EMBRYO_QUAL,
  U6_SILVER_HORN_NONE_TEXT, U6_SILVER_HORN_NOT_NOW_TEXT, u6SilverHornEmbryoQuanRuntime, u6SilverHornSiteRuntime
}: typeof import("../common/u6_silver_horn.ts") = require("../common/u6_silver_horn.ts");
const { U6_OBJ_TELESCOPE, U6_TELESCOPE_DONE_TEXT, U6_TELESCOPE_PROMPT_TEXT }: typeof import("../common/u6_telescope.ts") = require("../common/u6_telescope.ts");
const { U6_OBJ_ORB_OF_THE_MOONS, U6_ORB_SELECT_RANGE, U6_ORB_TALK_FLAG_INDEX, u6OrbUseRuntime }: typeof import("./use_orb_runtime.ts") = require("./use_orb_runtime.ts");
const { isU6HouseholdUseTypeRuntime, u6HouseholdUseRuntime, U6_FOUNTAIN_WISH_MAX_CHARS, U6_OBJ_COW }: typeof import("./use_household_runtime.ts") = require("./use_household_runtime.ts");
const {
  isU6MechanismUseTypeRuntime, isU6PassthroughTypeRuntime, u6DrawbridgeUseRuntime, u6LeverUseRuntime, u6PassthroughUseRuntime,
  U6_NO_DRAWBRIDGE_TEXT, U6_OBJ_CRANK, U6_OBJ_DRAWBRIDGE, U6_OBJ_MECHANISM_MARKER
}: typeof import("./use_mechanism_runtime.ts") = require("./use_mechanism_runtime.ts");
const {
  normalizeWorldRouteInteractionVerbRuntime,
  worldObjectInteractionVerbListRuntime
} = require("../common/world_interaction_contract.ts");
const {
  normalizeWorldObjectHolderKindRuntime
} = require("../common/world_object_contract.ts");
const { analyzeContainmentChainViaSimCore, analyzeContainmentChainsBatchViaSimCore } = require("./world_assoc_chain_bridge.ts");
const { selectWorldObjectsViaSimCore } = require("./world_objects_query_bridge.ts");
const { U6MapRuntime } = require("./world_map_runtime.ts");
const {
  activeObjectsAnchoredAt,
  canNpcStepInto,
  canAvatarStepInto,
  isNpcDoorTypeRuntime,
  npcDoorFrameRuntime,
  objectFootprintCells,
  objectTilesOverCell,
  refreshWorldObjectIndexes
} = require("./world_object_collision.ts");
const {
  applyBaselineTakeCloneRuntime,
  applySpawnedObjectLifecycleForInteractionRuntime,
  canTakeWorldObject,
  expireDueWorldObjectLifecycleDeltasRuntime,
  isBaselineWorldObject,
  sanitizeSnapshotInventoryBase64,
  worldObjectInteractionPayload,
  worldObjectInventoryPayload,
  worldObjectTakeInventoryPayload
} = require("./world_object_policy.ts");
const {
  compareLegacyWorldObjectOrder,
  findActiveObjectByKey,
  normalizeWorldObjectDeltas,
  persistPatchedObject,
  persistObjectFrameRuntime,
  containerHasTrapRuntime,
  containedObjectsDeepRuntime,
  containedObjectsInFindInvOrderRuntime,
  consumeOneOfStackRuntime,
  useUpOneRuntime,
  giveInventoryObjectRuntime,
  addInventoryObjectRuntime,
  persistObjectCoordUseRuntime,
  persistObjectAmountRuntime,
  persistObjectTypeRuntime,
  deleteWorldObjectRuntime,
  splitStackRuntime,
  spawnMapObjectRuntime,
  lookSearchWorldObjectRuntime,
  spillContainerContentsRuntime,
  moveObjectToMapRuntime,
  moveObjectIntoContainerRuntime,
  worldObjectMeta: buildWorldObjectMeta
}: typeof import("./world_object_state_runtime.ts") = require("./world_object_state_runtime.ts");
const {
  buildWorldObjectStateFromBaselineRuntime,
  loadBaseTileMapForWorldObjectsRuntime
} = require("./world_object_baseline_runtime.ts");
const {
  INTRO_PHASE_POST_RUNTIME,
  INTRO_PHASE_PRE_RUNTIME,
  defaultNpcRuntimeStateRuntime,
  loadNpcBaselineRuntime,
  loadScheduleRuntime,
  buildScheduledNpcStatesRuntime,
  normalizeNpcRuntimeStateRuntime
} = require("./npc_runtime.ts");
const {
  ensureConversationRuntimeState,
  startAuthoritativeConversation,
  replyAuthoritativeConversation
} = require("./conversation_runtime.ts");
const {
  deliverEmailRuntime
} = require("./email_runtime.ts");
const {
  ensureUserSchemaRuntime,
  findUserForBearerTokenRuntime,
  changeAccountPasswordRuntime,
  characterCreatedPayloadRuntime,
  characterSnapshotPayloadRuntime,
  issueEmailVerificationCodeRuntime,
  isValidEmailRuntime,
  listUserCharactersRuntime,
  loginAccountRuntime,
  migratePasswordRuntime,
  issuePasswordResetRuntime,
  resetAccountPasswordRuntime,
  normalizeEmailRuntime,
  normalizeServerCharactersRuntime,
  normalizeServerTokensRuntime,
  normalizeServerUsersRuntime,
  parseAuthHeaderRuntime,
  passwordRecoveryAccountRuntime,
  publicUserPayloadRuntime,
  setAccountEmailRuntime,
  secureSixDigitEmailVerificationCodeRuntime,
  validateCharacterNameRuntime,
  verifyAccountEmailRuntime
} = require("./server_account_runtime.ts");
const {
  advanceWorldClockMinuteRuntime,
  buildPresenceHeartbeatRowRuntime,
  characterSnapshotRouteIdRuntime,
  computeSnapshotHashRuntime,
  criticalMaintenancePayloadRuntime,
  criticalPolicyPayloadRuntime,
  defaultCriticalPolicyRuntime,
  defaultWorldInteractionLogRuntime,
  defaultWorldClockRuntime,
  defaultWorldSnapshotRuntime,
  introStatePayloadRuntime,
  introStateSavedPayloadRuntime,
  normalizeCriticalPolicyRuntime,
  normalizePresenceRowsRuntime,
  normalizeWorldInteractionLogRuntime,
  normalizeWorldClockRuntime,
  normalizeWorldSnapshotRuntime,
  presenceHeartbeatAckPayloadRuntime,
  presenceListPayloadRuntime,
  presenceLeaveAckPayloadRuntime,
  recordWorldInteractionEventRuntime,
  removePresenceForUserRuntime,
  removePresenceSessionRuntime,
  prunePresenceRowsRuntime,
  runtimeContractFromHeadersRuntime,
  runtimeContractPayloadRuntime,
  serverRouteAuthRequirementRuntime,
  serverHealthPayloadRuntime,
  runCriticalItemMaintenanceRuntime,
  snapshotSaveRuntime,
  upsertPresenceRowRuntime,
  validateCriticalPolicyBodyRuntime,
  validateIntroPhaseRuntime,
  validatePresenceSessionIdRuntime,
  validateWorldObjectDropPositionRuntime,
  worldClockPayloadRuntime,
  worldObjectsQueryRuntime,
  worldSnapshotReadPayloadRuntime,
  worldSnapshotSavedPayloadRuntime,
  worldObjectBaselineMutationResponseRuntime
} = require("./server_runtime.ts");
const {
  appendJsonLineRuntime,
  ensureServerDataDirRuntime,
  readJsonLinesRuntime
} = require("./server_file_store.ts");
const {
  bufferRequestBodyRuntime,
  readJsonBodyOrErrorRuntime,
  sendCorsPreflightRuntime,
  sendErrorRuntime: sendError,
  sendJsonRuntime: sendJson
}: typeof import("./server_http_runtime.ts") = require("./server_http_runtime.ts");
import type { BufferedRequestBodyRuntime } from "./server_http_runtime.ts";

const HOST = process.env.VM_NET_HOST || "127.0.0.1";
const PORT = Number.parseInt(process.env.VM_NET_PORT || "8081", 10);
const DATA_DIR = process.env.VM_NET_DATA_DIR || path.join(__dirname, "data");
const RUNTIME_DIR = process.env.VM_NET_RUNTIME_DIR || path.join(__dirname, "..", "assets", "runtime");
const OBJECT_BASELINE_DIR = process.env.VM_NET_OBJECT_BASELINE_DIR || path.join(__dirname, "..", "assets", "runtime", "savegame");
const MAX_BODY = 1024 * 1024;

/** WindDir from the saved game's OBJLIST: the wind a new world starts with. */
/** The saved game's OBJLIST, whose D_2C4A block holds the wind and the moonstones. */
function savedGameObjlist(): Buffer | null {
  try {
    const name = fs.readdirSync(OBJECT_BASELINE_DIR).find((entry: string) => /^objlist$/i.test(entry));
    return name ? fs.readFileSync(path.join(OBJECT_BASELINE_DIR, name)) : null;
  } catch {
    return null;
  }
}
/** A new world clock: the saved game's wind and moonstones. */
function savedGameClock(nowMs: number, raw?: unknown): WorldClockRuntime {
  const objlist = savedGameObjlist();
  const wind = u6WindFromObjlistRuntime(objlist);
  const moonstones = u6MoonstonesFromObjlistRuntime(objlist);
  return raw === undefined ? defaultWorldClockRuntime(nowMs, wind, moonstones) : normalizeWorldClockRuntime(raw, nowMs, wind, moonstones);
}
const SERVER_TICK_MS = Math.max(50, Number.parseInt(process.env.VM_NET_TICK_MS || "100", 10) || 100);
// Ultima VI Online documents this schedule cadence as one in-game day per real hour.
const SERVER_TICKS_PER_MINUTE = Math.max(1, Number.parseInt(process.env.VM_NET_TICKS_PER_MINUTE || "25", 10) || 25);
const SERVER_CLOCK_CATCHUP_MAX_MS = Math.max(0, Number.parseInt(process.env.VM_NET_CLOCK_CATCHUP_MAX_MS || "5000", 10) || 5000);
// Clock-only progress is checkpointed at most this often. Keeping it within the catch-up window lets
// a rollback or restart replay the unsaved ticks from wall time instead of losing them.
const SERVER_CLOCK_PERSIST_MS = Math.min(
  SERVER_CLOCK_CATCHUP_MAX_MS || 5000,
  Math.max(0, Number.parseInt(process.env.VM_NET_CLOCK_PERSIST_MS || "5000", 10) || 5000)
);
const SERVER_MINUTES_PER_HOUR = 60;
const SERVER_HOURS_PER_DAY = 24;
const SERVER_DAYS_PER_MONTH = 28;
const SERVER_MONTHS_PER_YEAR = 13;
const PRESENCE_TTL_MS = Math.max(1000, Number.parseInt(process.env.VM_NET_PRESENCE_TTL_MS || "10000", 10) || 10000);
const EMAIL_MODE = String(process.env.VM_EMAIL_MODE || "smtp").trim().toLowerCase();
const EMAIL_FROM = String(process.env.VM_EMAIL_FROM || "no-reply@virtuemachine.local").trim();
const EMAIL_SMTP_HOST = String(process.env.VM_EMAIL_SMTP_HOST || "127.0.0.1").trim();
const EMAIL_SMTP_PORT = Number.parseInt(process.env.VM_EMAIL_SMTP_PORT || "25", 10);
const EMAIL_SMTP_SECURE = String(process.env.VM_EMAIL_SMTP_SECURE || "off").trim().toLowerCase() !== "off";
const EMAIL_SMTP_USER = String(process.env.VM_EMAIL_SMTP_USER || "").trim();
const EMAIL_SMTP_PASS = String(process.env.VM_EMAIL_SMTP_PASS || "");
const EMAIL_SMTP_HELO = String(process.env.VM_EMAIL_SMTP_HELO || "localhost").trim();
const EMAIL_SMTP_TIMEOUT_MS = Math.max(1000, Number.parseInt(process.env.VM_EMAIL_SMTP_TIMEOUT_MS || "10000", 10) || 10000);
const EMAIL_RESEND_API_KEY = String(process.env.VM_EMAIL_RESEND_API_KEY || "").trim();
const EMAIL_RESEND_BASE_URL = String(process.env.VM_EMAIL_RESEND_BASE_URL || "https://api.resend.com/emails").trim();

const FILES = {
  users: path.join(DATA_DIR, "users.json"),
  tokens: path.join(DATA_DIR, "tokens.json"),
  characters: path.join(DATA_DIR, "characters.json"),
  worldSnapshot: path.join(DATA_DIR, "world_snapshot.json"),
  emailOutbox: path.join(DATA_DIR, "email_outbox.log"),
  presence: path.join(DATA_DIR, "presence.json"),
  worldClock: path.join(DATA_DIR, "world_clock.json"),
  npcRuntime: path.join(DATA_DIR, "world_npc_runtime.json"),
  npcStates: path.join(DATA_DIR, "world_npc_states.json"),
  criticalPolicy: path.join(DATA_DIR, "critical_item_policy.json"),
  recoveriesLog: path.join(DATA_DIR, "critical_item_recoveries.log"),
  worldObjectDeltas: path.join(DATA_DIR, "world_object_deltas.json"),
  worldInteractionLog: path.join(DATA_DIR, "world_interaction_log.json")
};
const stateStore = new ServerStateStore(DATA_DIR, Object.values(FILES).filter((file: string) => file.endsWith(".json")));
let activeRequestNowMs: number | null = null;
/** The wall time of a movement round (u6_move_points.ts); 0 lets every step through at once. */
const MOVE_ROUND_MS = ((raw: number) => Number.isInteger(raw) && raw >= 0 ? raw : U6_MOVE_ROUND_MS)(Number.parseInt(process.env.VM_NET_MOVE_ROUND_MS ?? "", 10));
/**
 * When each character's steps are paid for, by character id. Kept in memory
 * only: a restart lets everyone rest.
 */
const moveReadyAtMs = new Map<string, number>();
/** The readied weapon whose blow an Attack asks for next, by character id (`/api/world/attack`). */
const attackNextWeapon = new Map<string, number>();
function requestTimeMs(): number { return activeRequestNowMs ?? Date.now(); }
let activeCommand: { method: string; route: string; now_ms: number; body?: unknown } | null = null;
let stateCheckpoint: { seq: number; hash: string } | null = null;
function readStateRecord<T>(file: string, fallback: T, validate: (raw: unknown) => T | null | undefined): T {
  return stateStore.read(file, fallback, validate);
}
const INTRO_PHASE_PRE = INTRO_PHASE_PRE_RUNTIME;
const INTRO_PHASE_POST = INTRO_PHASE_POST_RUNTIME;

type ServerState = {
  characters: ServerCharacterRuntime[];
  conversationArchives: unknown;
  conversationSessions: ConversationSessionMapRuntime;
  criticalPolicy: CriticalItemPolicyRuntime[];
  introState: { phase: string };
  mapRuntime: U6MapRuntimeType;
  npcBaseline: NpcBaselineRuntime;
  npcPilot: ScheduledNpcStateRuntime[];
  npcPilotById: Map<number, ScheduledNpcStateRuntime>;
  npcRuntime: NpcBaselineRuntime | null;
  npcRuntimeById: Map<number, NpcRenderableEntry>;
  npcRuntimePersist: NpcRuntimePersistRuntime;
  npcScheduleById: Map<number, ScheduledNpcStateRuntime>;
  npcStates: ScheduledNpcStateRuntime[];
  presence: PresenceRowRuntime[];
  scheduleRuntime: U6ScheduleTableRuntime;
  tokens: ServerTokenRuntime[];
  users: ServerUserRuntime[];
  recentExpiredWorldObjectKeys: string[];
  worldClock: WorldClockRuntime;
  worldInteractionLog: WorldInteractionLogRuntime;
  worldObjects: WorldObjectState;
  worldSnapshot: WorldSnapshotRuntime;
};

type ServerRequestBody = {
  /** A guard's question answered: Y or N (`/api/world/arrest`). */
  answer?: unknown;
  /** The cell attacked, and which readied weapon strikes (`/api/world/attack`). */
  x?: unknown;
  y?: unknown;
  weapon_index?: unknown;
  character_id?: unknown;
  dx?: unknown;
  dy?: unknown;
  seq?: unknown;
  open?: unknown;
  ready?: unknown;
  reset_token?: unknown;
  request_id?: unknown;
  actor_id?: unknown;
  actor_x?: unknown;
  actor_y?: unknown;
  actor_z?: unknown;
  code?: unknown;
  container_key?: unknown;
  critical_item_policy?: unknown;
  drop_x?: unknown;
  drop_y?: unknown;
  drop_z?: unknown;
  email?: unknown;
  name?: unknown;
  new_password?: unknown;
  npc_id?: unknown;
  old_password?: unknown;
  password?: unknown;
  phase?: unknown;
  player_name?: unknown;
  saved_tick?: unknown;
  schema_version?: unknown;
  session_id?: unknown;
  sim_core_version?: unknown;
  snapshot_base64?: unknown;
  target_key?: unknown;
  tool_key?: unknown;
  typed?: unknown;
  username?: unknown;
  verb?: unknown;
  wish?: unknown;
  mantra?: unknown;
  direction?: unknown;
  whom?: unknown;
  where?: unknown;
  quantity?: unknown;
};

function nowIso() {
  return new Date().toISOString();
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function ensureDataDir() {
  ensureServerDataDirRuntime(DATA_DIR);
}

function asServerRequestBody(raw: unknown): ServerRequestBody {
  if (!raw || typeof raw !== "object") {
    return {};
  }
  return raw as ServerRequestBody;
}

async function readBodyOrBadJson(req: IncomingMessage, res: ServerResponse): Promise<{ ok: true; body: ServerRequestBody } | { ok: false }> {
  const result = await readJsonBodyOrErrorRuntime({
    req,
    res,
    buffered: bufferedRequestBodies.get(req),
    maxBodyBytes: MAX_BODY,
    coerce: asServerRequestBody,
    errorMessage
  });
  if (activeCommand && result.ok) activeCommand.body = result.body;
  return result;
}

function defaultWorldSnapshot(): WorldSnapshotRuntime {
  return defaultWorldSnapshotRuntime(nowIso());
}

function rebuildNpcRuntimeState(state: ServerState): void {
  const introPhase = String(state?.npcRuntimePersist?.intro_phase || INTRO_PHASE_POST).trim().toLowerCase() === INTRO_PHASE_PRE
    ? INTRO_PHASE_PRE
    : INTRO_PHASE_POST;
  const talkFlags = Array.isArray(state?.npcRuntimePersist?.talk_flags)
    ? state.npcRuntimePersist.talk_flags.slice(0, 0x100)
    : defaultNpcRuntimeStateRuntime(state.npcBaseline).talk_flags;
  state.introState = {
    phase: introPhase
  };
  state.npcRuntime = {
    ...state.npcBaseline,
    talkFlags
  };
  state.npcRuntimeById = new Map();
  for (const entry of state.npcRuntime.entries) {
    state.npcRuntimeById.set(Number(entry.id) | 0, entry);
  }
  if (!Array.isArray(state.npcStates)) {
    state.npcStates = buildScheduledNpcStatesRuntime(
      state.npcRuntime,
      state.scheduleRuntime,
      state.worldClock,
      [],
      0,
      scheduledNpcStepRules(state)
    );
  }
  rebuildNpcScheduleIndex(state);
  state.npcRuntimePersist = {
    intro_phase: introPhase,
    talk_flags: state.npcRuntime.talkFlags
  };
}

function rebuildNpcScheduleIndex(state: ServerState): void {
  state.npcPilot = Array.isArray(state.npcStates) ? state.npcStates : [];
  state.npcPilotById = new Map();
  state.npcScheduleById = new Map();
  for (const row of state.npcPilot) {
    const npcId = Number(row.npc_id) | 0;
    state.npcPilotById.set(npcId, row);
    state.npcScheduleById.set(npcId, row);
  }
}

/**
 * A scheduled NPC walks to its schedule place through doors that are not
 * locked, closing the door it leaves and opening the one it steps onto
 * (C_1E0F_2001 around MoveObj in TryStraightMove and __TryDiagMove). The
 * original grants this to MONSTER_4000 classes; every scheduled NPC is a
 * humanoid (OBJ_178-OBJ_19F), and Nuvie lets any actor walking to its schedule
 * place use doors (ACTOR_OPEN_DOORS), so all of them do.
 */
function scheduledNpcStepRules(state: ServerState): ScheduledNpcBuildOptionsRuntime {
  return {
    canStep: (step: ScheduledNpcStepRuntime) => canNpcStepInto(state, step, { opensDoors: true }),
    onStep: (from, to) => {
      setNpcDoorAt(state, from, true);
      setNpcDoorAt(state, to, false);
    }
  };
}

/**
 * C_1E0F_2001 at the NPC's place, in FindLoc order: a passthrough slides
 * (C_27A1_5DF2, its text off), and the first door takes the closed or open
 * frame and ends the search.
 */
function setNpcDoorAt(state: ServerState, place: { x: number; y: number; z: number }, closing: boolean): void {
  for (const obj of findLocObjects(place.x, place.y, place.z)) {
    if (isNpcDoorTypeRuntime(obj.type)) {
      const frame = npcDoorFrameRuntime(obj.frame, closing);
      if (frame !== (Number(obj.frame) | 0)) persistObjectFrameRuntime(state, obj, frame);
      return;
    }
    if (isU6PassthroughTypeRuntime(obj.type)) slidePassthrough(obj, (x, y) => npcOrAvatarStandsAt(x, y, place.z));
  }
}

/** FindLoc finds an actor at the cell: a scheduled NPC, or a player character in the world. */
function npcOrAvatarStandsAt(x: number, y: number, z: number): boolean {
  const at = (p: { x?: unknown; y?: unknown; z?: unknown } | null | undefined) => !!p && Number(p.x) === x && Number(p.y) === y && Number(p.z) === z;
  return (state.npcStates || []).some(npc => at(npc)) || (state.presence || []).some(row => at({ x: row.map_x, y: row.map_y, z: row.map_z }));
}

function updateNpcScheduleStates(state: ServerState, elapsedTicks: number): void {
  if (!state?.npcRuntime || !state?.scheduleRuntime || !state?.worldClock) {
    return;
  }
  state.npcStates = buildScheduledNpcStatesRuntime(
    state.npcRuntime,
    state.scheduleRuntime,
    state.worldClock,
    Array.isArray(state.npcStates) ? state.npcStates : [],
    elapsedTicks,
    scheduledNpcStepRules(state)
  );
  rebuildNpcScheduleIndex(state);
}

function buildWorldObjectState(runtimeDir: string, rawDeltas: unknown): WorldObjectState {
  return buildWorldObjectStateFromBaselineRuntime({
    nowIso,
    nowMs: () => requestTimeMs(),
    objectBaselineDir: OBJECT_BASELINE_DIR,
    rawDeltas,
    runtimeDir
  });
}

function worldObjectMeta(state: Pick<ServerState, "worldObjects">) {
  return {
    ...buildWorldObjectMeta(state, OBJECT_BASELINE_DIR),
    expired_objects: Array.isArray((state as Partial<ServerState>).recentExpiredWorldObjectKeys)
      ? [...((state as Partial<ServerState>).recentExpiredWorldObjectKeys || [])]
      : []
  };
}

function expireDueWorldObjectLifecycles(state: ServerState, nowMs = requestTimeMs()): boolean {
  state.recentExpiredWorldObjectKeys = [];
  const expiration = expireDueWorldObjectLifecycleDeltasRuntime(state, nowMs);
  if (!expiration.changed) {
    return false;
  }
  state.recentExpiredWorldObjectKeys = expiration.expired_object_keys;
  const revision = state.worldObjects.revision;
  state.worldObjects = buildWorldObjectState(RUNTIME_DIR, state.worldObjects.deltas);
  state.worldObjects.revision = revision;
  refreshWorldObjectIndexes(state);
  return true;
}

function reloadWorldObjectBaseline(state: ServerState): void {
  state.worldObjects = buildWorldObjectState(RUNTIME_DIR, null);
  state.mapRuntime = new U6MapRuntime(RUNTIME_DIR);

  state.worldInteractionLog = defaultWorldInteractionLogRuntime();

}

function advanceWorldClockMinute(clock: Parameters<typeof advanceWorldClockMinuteRuntime>[0]): void {
  advanceWorldClockMinuteRuntime(clock, {
    daysPerMonth: SERVER_DAYS_PER_MONTH,
    hoursPerDay: SERVER_HOURS_PER_DAY,
    minutesPerHour: SERVER_MINUTES_PER_HOUR,
    monthsPerYear: SERVER_MONTHS_PER_YEAR
  });
}

/** DrunkCounter falls by one as each hour ends, for every character. */
function soberHour(): void {
  for (const c of state.characters) {
    const progress = c.progress as AvatarProgressRuntime;
    if (progress?.drunk_counter) progress.drunk_counter = u6SoberHourRuntime(progress.drunk_counter);
  }
}

/** Advances the clock to wall time; reports whether any tick elapsed. */
function updateAuthoritativeClock(state: ServerState): { clock: WorldClockRuntime; advanced: boolean } {
  const nowMs = requestTimeMs();
  if (!state.worldClock) {
    state.worldClock = savedGameClock(Date.now());
  }
  const clock = state.worldClock;
  let deltaMs = nowMs - Number(clock.last_advanced_at_ms || 0);
  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    deltaMs = 0;
  }
  if (SERVER_CLOCK_CATCHUP_MAX_MS > 0 && deltaMs > SERVER_CLOCK_CATCHUP_MAX_MS) {
    deltaMs = SERVER_CLOCK_CATCHUP_MAX_MS;
  }
  const steps = Math.floor(deltaMs / SERVER_TICK_MS);
  if (steps <= 0) {
    return { clock, advanced: false };
  }
  for (let i = 0; i < steps; i += 1) {
    clock.tick = (clock.tick + 1) >>> 0;
    if ((clock.tick % SERVER_TICKS_PER_MINUTE) === 0) {
      const hour = clock.time_h;
      advanceWorldClockMinute(clock);
      if (clock.time_h !== hour) {
        syncMoongates();
        soberHour();
      }
      // C_0A33_1355 runs C_0A33_12F6(0) as time passes.
      clock.wind_dir = u6WindStepRuntime(clock.wind_dir, clockOsiRand);
      runStatusMinute();
      burnPowderFuse();
      runCreatureRound();
    }
  }
  clock.last_advanced_at_ms = nowMs - (deltaMs % SERVER_TICK_MS);
  rebuildNpcRuntimeState(state);
  updateNpcScheduleStates(state, steps);
  return { clock, advanced: true };
}

function loadState(): ServerState {
  ensureDataDir();
  const rawWorldObjectDeltas = readStateRecord<WorldObjectDeltas | null>(FILES.worldObjectDeltas, null, normalizeWorldObjectDeltas);
  if (rawWorldObjectDeltas) for (const respawn of Object.values(rawWorldObjectDeltas.respawns)) {
    if (respawn.respawn_ms !== 300000) {
      respawn.respawn_ms = 300000;
      respawn.due_at_ms = respawn.taken_at_ms + 300000;
    }
  }
  const worldObjects = buildWorldObjectState(RUNTIME_DIR, rawWorldObjectDeltas);
  const npcBaseline = loadNpcBaselineRuntime(RUNTIME_DIR);
  const scheduleRuntime = loadScheduleRuntime(RUNTIME_DIR);
  const state: ServerState = {
    users: readStateRecord(FILES.users, [], normalizeServerUsersRuntime),
    tokens: readStateRecord(FILES.tokens, [], normalizeServerTokensRuntime),
    characters: readStateRecord(FILES.characters, [], normalizeServerCharactersRuntime),
    worldSnapshot: readStateRecord(FILES.worldSnapshot, defaultWorldSnapshot(), (raw: unknown) => normalizeWorldSnapshotRuntime(raw, nowIso())),
    presence: readStateRecord(FILES.presence, [], normalizePresenceRowsRuntime),
    worldClock: readStateRecord(FILES.worldClock, savedGameClock(Date.now()), (raw: unknown) => savedGameClock(Date.now(), raw)),
    npcBaseline,
    scheduleRuntime,
    npcRuntimePersist: readStateRecord(FILES.npcRuntime, defaultNpcRuntimeStateRuntime(npcBaseline), (raw: unknown) => normalizeNpcRuntimeStateRuntime(raw, npcBaseline)),
    introState: {
      phase: INTRO_PHASE_POST
    },
    npcRuntime: null,
    npcRuntimeById: new Map<number, NpcRenderableEntry>(),
    npcStates: readStateRecord(FILES.npcStates, [], (raw: unknown) => {
      if (!Array.isArray(raw) || !raw.every(row => row && typeof row === "object" && Number.isInteger(row.npc_id) && Number.isInteger(row.x) && Number.isInteger(row.y) && Number.isInteger(row.z))) return null;
      return raw as ScheduledNpcStateRuntime[];
    }),
    npcScheduleById: new Map<number, ScheduledNpcStateRuntime>(),
    npcPilot: [],
    npcPilotById: new Map<number, ScheduledNpcStateRuntime>(),
    conversationArchives: null,
    conversationSessions: Object.create(null),
    criticalPolicy: readStateRecord(FILES.criticalPolicy, defaultCriticalPolicyRuntime(), normalizeCriticalPolicyRuntime),
    worldObjects,
    mapRuntime: new U6MapRuntime(RUNTIME_DIR),
    recentExpiredWorldObjectKeys: [],
    worldInteractionLog: readStateRecord(FILES.worldInteractionLog, defaultWorldInteractionLogRuntime(), normalizeWorldInteractionLogRuntime)
  };
  if (!Array.isArray(state.presence)) {
    state.presence = [];
  }
  for (const user of state.users) {
    ensureUserSchemaRuntime(user);
    migratePasswordRuntime(user);
  }
  for (const character of state.characters) {
    character.progress = character.progress ? normalizeAvatarProgressRuntime(character.progress, npcBaseline.talkFlags || [], avatarBaselineStats(npcBaseline), npcBaseline.karma)
      : migrateLegacyAvatarRuntime(character.snapshot_base64, npcBaseline.talkFlags || [], npcBaseline.party.slice(0, npcBaseline.partySize), avatarBaselineStats(npcBaseline), npcBaseline.karma);
  }
  rebuildNpcRuntimeState(state);
  ensureConversationRuntimeState(state, RUNTIME_DIR);
  return state;
}

/** Every character starts with the attributes of the save's avatar, Party[0]. */
function avatarBaselineStats(baseline: NpcBaselineRuntime): U6ActorStatsRuntime {
  return baseline.actorStats?.[baseline.party?.[0] || 1] ?? U6_DEFAULT_ACTOR_STATS;
}

let lastPersistAtMs = 0;

/**
 * Checkpoints clock and presence progress from polling routes at most every SERVER_CLOCK_PERSIST_MS.
 * Commands that change authoritative state still call persistState directly.
 */
function persistPeriodicProgress(): void {
  if (Date.now() - lastPersistAtMs >= SERVER_CLOCK_PERSIST_MS) persistState(state);
}

function persistState(state: ServerState): void {
  lastPersistAtMs = Date.now();
  const records = {
    [FILES.users]: state.users,
    [FILES.tokens]: state.tokens,
    [FILES.characters]: state.characters,
    [FILES.worldSnapshot]: state.worldSnapshot,
    [FILES.presence]: state.presence,
    [FILES.worldClock]: state.worldClock,
    [FILES.npcRuntime]: state.npcRuntimePersist,
    [FILES.npcStates]: state.npcStates,
    [FILES.criticalPolicy]: state.criticalPolicy,
    [FILES.worldObjectDeltas]: state.worldObjects.deltas,
    [FILES.worldInteractionLog]: state.worldInteractionLog
  };
  const { last_advanced_at_ms: _wallClock, ...clock } = state.worldClock;
  stateCheckpoint = stateStore.commit(records, {
    clock,
    avatars: state.characters.map(c => ({ character_id: c.character_id, user_id: c.user_id, progress: c.progress })),
    objects: state.worldObjects.deltas,
    npcs: state.npcStates,
    interaction_log: state.worldInteractionLog
  }, state.worldClock.tick, activeCommand);
}

function requireCharacter(user: ServerUserRuntime, requested: unknown, res: ServerResponse): ServerCharacterRuntime | null {
  const character = ownedCharacterRuntime(state.characters, String(user.user_id), requested);
  if (!character) sendError(res, 403, "character_not_owned", "Select a character belonging to this account");
  else character.progress ??= normalizeAvatarProgressRuntime(null, state.npcBaseline.talkFlags || [], avatarBaselineStats(state.npcBaseline), state.npcBaseline.karma);
  return character;
}

/** GetQual: the high byte of an object's Amount. */
function qualityOf(obj: WorldObject): number {
  return (Number(obj.amount) >> 8) & 0xff;
}

type CellRuntime = { x: number; y: number; z: number };

/**
 * Idempotent personal interaction receipts. Returns null after replying, either with the
 * cached payload for a retried request or with an error for a reused/invalid request ID.
 */
function beginInteractionReceipt(res: ServerResponse, progress: AvatarProgressRuntime, rawRequestId: unknown, fingerprintInput: unknown) {
  const requestId = String(rawRequestId || nodeCrypto.randomUUID());
  if (!/^[a-zA-Z0-9:_-]{8,180}$/.test(requestId)) { sendError(res, 400, "bad_request_id", "Invalid interaction request ID"); return null; }
  const fingerprint = authoritativeStateHashRuntime(fingerprintInput);
  const existing = Object.hasOwn(progress.interaction_receipts, requestId) ? progress.interaction_receipts[requestId] : null;
  if (existing) {
    if (existing.fingerprint !== fingerprint) sendError(res, 409, "request_id_conflict", "Request ID was used for a different interaction");
    else sendJson(res, 200, existing.payload);
    return null;
  }
  return {
    requestId,
    commit: (payload: Record<string, unknown>) => { rememberReceiptRuntime(progress.interaction_receipts, requestId, { fingerprint, payload }); }
  };
}

/**
 * A receipt for a command that takes the character's turn. A paralyzed, sleeping
 * or dead character has none (`Isbis_0016`); the original hands control to another
 * party member and prints "`%s fails to respond." (D_356A_00DF) when one is picked.
 * Each player has only its own character, so the command is refused with that line.
 */
function beginTurnReceipt(res: ServerResponse, character: ServerCharacterRuntime, rawRequestId: unknown, fingerprintInput: unknown) {
  const progress = character.progress as AvatarProgressRuntime;
  const receipt = beginInteractionReceipt(res, progress, rawRequestId, fingerprintInput);
  if (receipt && !u6ActorRespondsRuntime(progress.stats)) {
    sendError(res, 409, "no_turn", `${String(character.name || "")} fails to respond.`);
    return null;
  }
  return receipt;
}

/** Range is measured to the footprint cell nearest the actor, as for multi-tile doors. */
function nearestFootprintCell(target: WorldObject, actor: CellRuntime): CellRuntime {
  const distance = (cell: CellRuntime) => Math.max(Math.abs(cell.x - actor.x), Math.abs(cell.y - actor.y));
  const anchor = { x: Number(target.x) | 0, y: Number(target.y) | 0, z: Number(target.z) | 0 };
  return objectFootprintCells(target, state.worldObjects.tileFlags)
    .reduce((best: CellRuntime, cell: CellRuntime) => (distance(cell) < distance(best) ? cell : best), anchor);
}

function heldByCharacter(target: WorldObject, characterId: string): boolean {
  return target.holder_kind === "npc" && String(target.holder_key || target.holder_id || "") === characterId;
}

/** The object and everything inside it, at any depth (Link order within each container). */
function objectAndContents(obj: WorldObject): WorldObject[] {
  const out = [obj];
  for (let i = 0; i < out.length; i += 1) out.push(...containedObjectsInFindInvOrderRuntime(state, out[i]));
  return out;
}

/** AI_SLEEP: an NPC asleep by its schedule (C_1E0F sets ASLEEP on arriving). */
const NPC_MODE_SLEEP = 0x91;

/**
 * The 11 by 11 cells a character at `at` sees, as C_1100_0306 blacks them out
 * (`legacy_view_tile_runtime.ts`, shared with the client's view).
 */
function characterViewRuntime(at: CellRuntime) {
  const tileFlags = state.worldObjects.tileFlags;
  const flags2 = state.worldObjects.tileFlags2;
  const terrain = state.worldObjects.terrainType;
  const mapTileAt = (x: number, y: number, z: number) => (state.mapRuntime?.tileAt(x, y, z) ?? 0) & 0xffff;
  const terrainOf = (tile: number) => terrain?.[tile & 0x7ff] ?? 0;
  const view = buildLegacyViewContextRuntime({
    dateD: state.worldClock.date_d, dateM: state.worldClock.date_m, timeH: state.worldClock.time_h, timeM: state.worldClock.time_m,
    hasWallTerrain: (tile) => (terrainOf(tile) & 0x04) !== 0,
    isBackgroundObjectTile: (tile) => ((flags2?.[tile & 0x7ff] ?? 0) & 0x20) !== 0,
    mapTileAt,
    objectsAt: (x, y, z) => findLocObjects(x, y, z).map((obj: WorldObject) => ({
      baseTile: Number(obj.tile_id) & 0xffff, frame: 0, order: 0, type: Number(obj.type), x, y, z
    })),
    resolveAnimatedObjectTile: (obj) => obj.baseTile,
    startX: at.x - 5, startY: at.y - 5, wz: at.z, viewW: 11, viewH: 11,
    tileFlagsForTile: (tile) => tileFlags?.[tile & 0x7ff] ?? 0
  });
  return { seen: (x: number, y: number) => !shouldBlackoutTileRuntime(mapTileAt(x, y, at.z), x, y, { terrainOf, viewCtx: view }) };
}

/** C_27A1_18F5's search for a witness: an awake NEUTRAL NPC on the thief's screen, in sight (C_1703_0153). */
function theftWitnessed(thief: CellRuntime): boolean {
  const witnesses = (state.npcStates || []).filter((npc) => npc.z === thief.z && u6OnThiefScreenRuntime(thief, npc)
    && u6TheftWitnessRuntime({
      id: npc.npc_id,
      npcStatus: Number(state.npcBaseline.actorStats?.[npc.npc_id]?.npc_status) | 0,
      asleep: npc.mode === NPC_MODE_SLEEP || ((Number(state.npcBaseline.actorStats?.[npc.npc_id]?.npc_status) | 0) & U6_NPC_STATUS.ASLEEP) !== 0
    }));
  if (!witnesses.length) return false;
  const view = characterViewRuntime(thief);
  return witnesses.some((npc) => view.seen(npc.x, npc.y));
}

/**
 * The end of Get (C_27A1_18F5, `theft_runtime.ts`): taking what is not the
 * party's on the surface costs karma, and marks it and its contents the
 * taker's. Returns the lines and sound for the taker's client, or null.
 */
function takeMayBeTheft(taken: WorldObject, character: ServerCharacterRuntime) {
  const progress = character.progress as AvatarProgressRuntime;
  const held = objectAndContents(taken);
  const theft = u6TheftRuntime({
    okToGet: u6IsOkToGetRuntime(held.map((obj) => Number(obj.status) | 0)),
    z: progress.position.z,
    witnessed: false
  });
  if (!theft) return null;
  for (const obj of held) {
    obj.status = (Number(obj.status) | U6_OBJ_STATUS_OWNED) & 0xff;
    persistPatchedObject(state, obj);
  }
  const witnessed = theftWitnessed(progress.position);
  const seen = u6TheftRuntime({ okToGet: false, z: 0, witnessed })!;
  progress.karma = u6SubKarmaRuntime(progress.karma, seen.karma);
  // "Stop Thief!!!" is C_2337_1B0E: the guards about come to arrest the thief.
  if (witnessed) hueAndCry(character);
  return { lines: seen.lines, sound: seen.sound };
}

/**
 * Approximates the original FindLoc() top-object test of the Use verb ("Not now!").
 * The port does not yet model the original location-chain order, so baseline objects that
 * share a door cell (floor tiles, wall decor) never block; anything placed there at runtime,
 * an NPC, or an avatar does.
 */
function useBlockerAt(target: WorldObject, character: ServerCharacterRuntime): { type: number; ignorable: boolean } | null {
  const x = Number(target.x) | 0;
  const y = Number(target.y) | 0;
  const z = Number(target.z) | 0;
  const tileFlags = state.worldObjects.tileFlags;
  for (const obj of activeObjectsAnchoredAt(state, x, y, z)) {
    const kind = String(obj.source_kind || "baseline");
    if (obj === target || kind === "baseline" || kind === "") continue;
    return { type: Number(obj.type) & 0x3ff, ignorable: !!tileFlags && (tileFlags[Number(obj.tile_id) & 0x7ff] & 0x10) !== 0 };
  }
  return actorStandsAt(character, x, y, z) ? { type: 0, ignorable: false } : null;
}

/**
 * The authoritative half of Look (C_27A1_0C67): the object's total weight, the
 * book qualities it would read, and the search, which can spill a container or
 * reveal a secret door. The client words the result.
 */
function lookAtWorldObject(target: WorldObject, onMap: boolean, actor: CellRuntime) {
  const typeWeights = state.worldObjects.typeWeights;
  const weight = u6ObjectWeightRuntime(target, typeWeights)
    + u6EncumbranceRuntime(containedObjectsDeepRuntime(state, target), typeWeights);
  const anchor = onMap ? nearestFootprintCell(target, actor) : actor;
  const withinReach = Math.abs(anchor.x - actor.x) <= 1 && Math.abs(anchor.y - actor.y) <= 1;
  let readable: number[] | null = null;
  if (u6LookCanReadRuntime(target.type, { carried: !onMap, withinReach })) {
    // Carried, the object's own text; on the map, the text of every object on the cell.
    const sources = onMap ? activeObjectsAnchoredAt(state, target.x, target.y, target.z) : [target];
    readable = sources.map(qualityOf).filter((q: number) => q !== 0);
  }
  // The original searches only when nothing was read, and only within reach.
  const search = onMap && withinReach && !readable?.length ? lookSearchWorldObjectRuntime(state, target) : null;
  const changed = !!search && (search.secretDoor || search.found.length > 0);
  if (changed) refreshWorldObjectIndexes(state);
  return {
    ok: true,
    target: { ...target },
    weight,
    readable,
    search: search ? { secret_door: search.secretDoor, found: search.found.map((obj) => ({ ...obj })) } : null,
    changed,
    object_revision: (stateCheckpoint?.seq || 0) + 1
  };
}

/**
 * C_27A1_2D8E: a key or lock pick used "On" a door or chest. The tool itself
 * must be in reach first, as for any Use; a broken lock pick is used up.
 */
function useKeyOnWorldObject(tool: WorldObject, target: WorldObject, progress: AvatarProgressRuntime) {
  const actor = progress.position;
  const type = Number(target.type) & 0x3ff;
  const onMap = (obj: WorldObject) => coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ;
  const result = (fields: { ok: boolean; stage: "tool" | "target"; message: number; newline: boolean; toolUsedUp?: boolean; changed?: boolean }) => ({
    ok: fields.ok, stage: fields.stage, tool: { ...tool }, tool_used_up: !!fields.toolUsedUp, target: { ...target },
    message: fields.message, message_text: worldUseMessageTextRuntime(fields.message, type), newline: fields.newline,
    changed: !!fields.changed, object_revision: (stateCheckpoint?.seq || 0) + 1
  });
  if (onMap(tool)) {
    // C_27A1_6179 checks the tool's own reach and stops before the key asks "On ".
    const cell = nearestFootprintCell(tool, actor);
    if (cell.z !== actor.z || Math.abs(cell.x - actor.x) > 1 || Math.abs(cell.y - actor.y) > 1) {
      return result({ ok: false, stage: "tool", message: WORLD_USE_MESSAGE.OUT_OF_RANGE, newline: true });
    }
  }
  const targetOnMap = onMap(target);
  const decision = applyCanonicalWorldUseKey({
    toolType: Number(tool.type), toolQuality: qualityOf(tool),
    type, frame: Number(target.frame), quality: qualityOf(target), onMap: targetOnMap,
    dex: u6GetDexRuntime(progress.stats), roll: osiRand(1, 30),
    actor, anchor: targetOnMap ? nearestFootprintCell(target, actor) : actor
  });
  if (!decision.ok) {
    if (decision.code !== "interaction_out_of_range") return { error: decision };
    return result({ ok: false, stage: "target", message: decision.useMessage, newline: false });
  }
  const frameChanged = decision.frame !== Number(target.frame);
  if (frameChanged) persistObjectFrameRuntime(state, target, decision.frame);
  const toolUsedUp = decision.toolBroke && !consumeOneOfStackRuntime(state, tool);
  const changed = frameChanged || decision.toolBroke;
  if (changed) refreshWorldObjectIndexes(state);
  return result({ ok: true, stage: "target", message: decision.message, newline: decision.newline, toolUsedUp, changed });
}

let baseTilesCache: Uint16Array | null = null;
/** The basetile table: an object's tile is its type's base tile plus its frame. */
function worldBaseTiles(): Uint16Array {
  baseTilesCache ??= loadBaseTileMapForWorldObjectsRuntime(RUNTIME_DIR) as Uint16Array;
  return baseTilesCache;
}

let lookEntriesCache: LegacyLookStringEntryRuntime[] | null = null;
/** look.lzd's strings, by tile; none when the file is missing. */
function lookEntries(): LegacyLookStringEntryRuntime[] {
  if (!lookEntriesCache) {
    try {
      lookEntriesCache = decodeLookLzdEntriesRuntime(new Uint8Array(fs.readFileSync(path.join(RUNTIME_DIR, "look.lzd"))), decompressU6LzwRuntime);
    } catch {
      lookEntriesCache = [];
    }
  }
  return lookEntriesCache;
}

/** GetObjectString: the look string of an object's tile, with its plural markers left for the client's console. */
function objectLookName(type: number, frame: number): string {
  return legacyLookupTileStringRuntime(((worldBaseTiles()[type & 0x3ff] ?? 0) + (frame | 0)) & 0x7ff, lookEntries());
}

/**
 * Use handlers that work on the user's own inventory (`use_household_runtime`):
 * drinks, the rubber duck, the Gargish scroll, the beehive, the churn, the well,
 * the fishing pole, the fountain, the fan and the sextant.
 * C_27A1_6179 has already printed the name; an on-map object must be within one tile.
 */
function useHouseholdObject(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean, wish?: string) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  if (onMap) {
    const anchor = nearestFootprintCell(target, actor);
    if (anchor.z !== actor.z || Math.abs(anchor.x - actor.x) > 1 || Math.abs(anchor.y - actor.y) > 1) {
      return { ...idleUseResult(target), ok: false, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!", changed: false, object_revision: (stateCheckpoint?.seq || 0) + 1 };
    }
  }
  return { ...runHouseholdUse(character, Number(target.type), target, onMap, wish), target: { ...target } };
}

/** Where an actor of the objlist stands now: its schedule's place, or where the save put it. */
function actorPlaceRuntime(npcId: number): { type: number; x: number; y: number; z: number } | null {
  const base = state.npcBaseline.entries.find((entry) => entry.id === npcId);
  if (!base) return null;
  const scheduled = state.npcStates.find((npc) => npc.npc_id === npcId);
  return { type: base.type & 0x3ff, ...(scheduled ? { x: scheduled.x, y: scheduled.y, z: scheduled.z } : { x: base.x, y: base.y, z: base.z }) };
}

/**
 * Use on an actor (C_27A1_6179 with an actor selected): it must be within a
 * step. Only the cow's handler (C_27A1_36E7) is ported; null for any other.
 */
function useActor(character: ServerCharacterRuntime, place: { type: number; x: number; y: number; z: number }) {
  if (place.type !== U6_OBJ_COW) return null;
  const actor = (character.progress as AvatarProgressRuntime).position;
  const idle = { search: false, found: [], trap: null, consumed: false, used_up: false, inventory_changed: false };
  if (place.z !== actor.z || Math.abs(place.x - actor.x) > 1 || Math.abs(place.y - actor.y) > 1) {
    return { ...idle, ok: false, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!", changed: false, object_revision: (stateCheckpoint?.seq || 0) + 1 };
  }
  return runHouseholdUse(character, place.type, null, true);
}

/**
 * A household handler's plan, carried out on the character's inventory.
 * `target` is the object used, or null for an actor (the cow).
 */
function runHouseholdUse(character: ServerCharacterRuntime, type: number, target: WorldObject | null, onMap: boolean, wish?: string) {
  const progress = character.progress as AvatarProgressRuntime;
  const actor = progress.position;
  const characterId = String(character.character_id);
  const revision = () => (stateCheckpoint?.seq || 0) + 1;
  const idle = { search: false, found: [], trap: null, consumed: false, used_up: false, inventory_changed: false };
  const typeWeights = state.worldObjects.typeWeights;
  // FindInv(actor): the character's own inventory, equipped or not.
  const inventory = state.worldObjects.active.filter((obj) => heldByCharacter(obj, characterId));
  const carriedWeight = inventory.reduce((sum, obj) => sum + (coordUseOfStatus(obj.status) === OBJ_COORD_USE_EQUIP
    ? Number(typeWeights?.[Number(obj.type) & 0x3ff]) || 0
    : u6ObjectWeightRuntime(obj, typeWeights) + u6EncumbranceRuntime(containedObjectsDeepRuntime(state, obj), typeWeights)), 0);
  const plan = u6HouseholdUseRuntime<WorldObject | null>({
    type, target,
    findInvType: (type) => inventory.find((obj) => (Number(obj.type) & 0x3ff) === type && qualityOf(obj) === 0) ?? null,
    strength: progress.stats.str, carriedWeight,
    fishing: {
      wetAt: (dx, dy) => ((state.worldObjects.terrainType?.[(state.mapRuntime?.tileAt(actor.x + dx, actor.y + dy, actor.z) || 0) & 0x7ff] ?? 0) & 0x01) !== 0,
      caughtFish: progress.fish_caught_hour === u6GameHourRuntime(state.worldClock),
      rand: osiRand
    },
    wish, rand: osiRand,
    wind: { dir: state.worldClock.wind_dir, z: actor.z },
    position: actor
  });
  if (!plan) throw new Error("not a household Use type");
  let usedUp = false;
  let objectsChanged = false;
  let inventoryChanged = false;
  for (const effect of plan.effects) {
    switch (effect.kind) {
      case "delete":
        if (!effect.obj) break;
        deleteWorldObjectRuntime(state, effect.obj);
        usedUp ||= effect.obj === target;
        inventoryChanged ||= effect.obj !== target || !onMap;
        objectsChanged = true;
        break;
      case "set_type":
        if (!effect.obj) break;
        persistObjectTypeRuntime(state, effect.obj, effect.type, worldBaseTiles());
        objectsChanged = inventoryChanged = true;
        break;
      case "give":
        giveInventoryObjectRuntime(state, {
          characterId, type: effect.type, baseTiles: worldBaseTiles(),
          objectKey: `inv:use-${effect.type}:${characterId}:${nodeCrypto.randomUUID()}`
        });
        objectsChanged = inventoryChanged = true;
        break;
      case "drunk":
        progress.drunk_counter = (progress.drunk_counter + 1) & U6_DRUNK_COUNTER_MASK;
        break;
      case "speaks_gargish":
        progress.speaks_gargish = true;
        break;
      case "catch_fish":
        giveInventoryObjectRuntime(state, {
          characterId, type: effect.type, baseTiles: worldBaseTiles(),
          objectKey: `inv:use-${effect.type}:${characterId}:${nodeCrypto.randomUUID()}`
        });
        progress.fish_caught_hour = u6GameHourRuntime(state.worldClock);
        objectsChanged = inventoryChanged = true;
        break;
      case "wind":
        state.worldClock.wind_dir = effect.dir;
        break;
    }
  }
  if (objectsChanged) refreshWorldObjectIndexes(state);
  return {
    ...idle, ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.text,
    consumed: usedUp, used_up: usedUp, inventory_changed: inventoryChanged,
    speaks_gargish: progress.speaks_gargish, changed: objectsChanged, object_revision: revision(),
    ...(plan.prompt ? { prompt: plan.prompt } : {}),
    wind_dir: u6WindAtLevelRuntime(state.worldClock.wind_dir, actor.z)
  };
}

/**
 * C_27A1_4FC6: a readied pick or shovel. Without a direction it asks
 * "Direction:"; with one it digs the cell that way (`use_dig_runtime.ts`).
 * Null for a direction that is not 0..7.
 */
/**
 * A rune (`use_rune_runtime`, C_27A1_4B98): asked first, "Mantra: "; given the
 * mantra, the shrine beside the user opens. Each moonstone of the rune's
 * virtue next to the user loses the force field on its cell, and every
 * gargoyle egg within 20 tiles of it is destroyed with its contents
 * (C_27A1_4B0B). The original's flash and chord (C_1944_0085) are the client's.
 */
function useRune(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean, mantra: string | undefined) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const revision = () => (stateCheckpoint?.seq || 0) + 1;
  const idle = idleUseResult(target);
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const plan = u6RuneUseRuntime({
    type: Number(target.type), mantra,
    moonstoneFrameAt: (dx, dy) => {
      const moonstone = searchTypeAt(actor.x + dx, actor.y + dy, actor.z, U6_OBJ_MOONSTONE);
      return moonstone ? Number(moonstone.frame) & 0x3f : null;
    }
  });
  if ("prompt" in plan) return { ...idle, ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.text, prompt: plan.prompt, object_revision: revision() };
  const removed: WorldObject[] = [];
  const remove = (obj: WorldObject) => {
    deleteWorldObjectRuntime(state, obj);
    removed.push({ ...obj });
  };
  for (const { dx, dy } of plan.shrines) {
    const x = actor.x + dx;
    const y = actor.y + dy;
    const field = searchTypeAt(x, y, actor.z, U6_OBJ_FORCE_FIELD);
    if (field) remove(field);
    const eggs = state.worldObjects.active.filter((obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_EGG
      && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && (Number(obj.z) | 0) === actor.z
      && Math.abs((Number(obj.x) | 0) - x) <= U6_GARGOYLE_EGG_RANGE && Math.abs((Number(obj.y) | 0) - y) <= U6_GARGOYLE_EGG_RANGE);
    for (const egg of eggs) {
      const first = containedObjectsInFindInvOrderRuntime(state, egg)[0];
      if (!first || !U6_GARGOYLE_EGG_CONTENTS.has(Number(first.type) & 0x3ff)) continue;
      for (const content of containedObjectsDeepRuntime(state, egg)) deleteWorldObjectRuntime(state, content);
      remove(egg);
    }
  }
  if (removed.length) refreshWorldObjectIndexes(state);
  return {
    ...idle, ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.text, shrine: plan.shrines.length > 0,
    removed, changed: removed.length > 0, object_revision: revision()
  };
}

/** The fields of a Use result that a handler leaves alone. */
function idleUseResult(target: WorldObject) {
  return {
    target: { ...target }, search: false, found: [], trap: null, consumed: false, used_up: false,
    inventory_changed: false, added: [] as WorldObject[], removed: [] as WorldObject[], changed: false
  };
}

/** "Out of range!" for an object on the map more than a step from the user, or null. */
function useOutOfRange(target: WorldObject, actor: CellRuntime, onMap: boolean) {
  if (!onMap) return null;
  const anchor = nearestFootprintCell(target, actor);
  if (anchor.z === actor.z && Math.abs(anchor.x - actor.x) <= 1 && Math.abs(anchor.y - actor.y) <= 1) return null;
  return {
    ...idleUseResult(target), ok: false, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!",
    object_revision: (stateCheckpoint?.seq || 0) + 1
  };
}

/**
 * A ladder (C_101C_089E): the user climbs to the level above (frame 1, and
 * always from the Gargoyle lands) or below, coming out at the ladder's place
 * there. The original refuses outside party mode; a player always climbs.
 */
function useLadder(target: WorldObject, character: ServerCharacterRuntime) {
  const progress = character.progress as AvatarProgressRuntime;
  const refused = useOutOfRange(target, progress.position, true);
  if (refused) return refused;
  progress.position = u6LevelChangeRuntime({
    x: Number(target.x) | 0, y: Number(target.y) | 0, z: progress.position.z,
    upLadder: (Number(target.frame) & 0x3f) === 1, quality: qualityOf(target)
  });
  return {
    ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: "",
    position: { ...progress.position }, changed: true, object_revision: (stateCheckpoint?.seq || 0) + 1
  };
}

/**
 * The orb of the moons (`use_orb_runtime.ts`). The user's own cell does not
 * stand in the gate's way; another character or a creature there does. Null
 * for a `where` that is not a cell within the cursor's reach.
 */
function useOrbOfTheMoons(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean, where: unknown) {
  const progress = character.progress as AvatarProgressRuntime;
  const actor = progress.position;
  let cell: { x: number; y: number } | undefined;
  if (where !== undefined) {
    const raw = where && typeof where === "object" ? where as { x?: unknown; y?: unknown } : null;
    const x = Number(raw?.x);
    const y = Number(raw?.y);
    if (!Number.isInteger(x) || !Number.isInteger(y)
      || Math.abs(x - actor.x) > U6_ORB_SELECT_RANGE || Math.abs(y - actor.y) > U6_ORB_SELECT_RANGE) return null;
    cell = { x, y };
  }
  const someoneElseAt = (x: number, y: number) => state.npcStates.some((npc) => npc.x === x && npc.y === y && npc.z === actor.z)
    || charactersInWorld(character).some((c) => {
      const at = (c.progress as AvatarProgressRuntime).position;
      return c !== character && at.x === x && at.y === y && at.z === actor.z;
    });
  const plan = u6OrbUseRuntime({
    onMap, talkFlag: Number(progress.talk_flags?.[U6_ORB_TALK_FLAG_INDEX]) | 0, user: actor, where: cell,
    takesGate: (x, y) => canAvatarStepInto(state, { to_x: x, to_y: y, to_z: actor.z }) && !someoneElseAt(x, y),
    hasTypeAt: (x, y, type) => !!searchTypeAt(x, y, actor.z, type)
  });
  const result = {
    ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.text,
    object_revision: (stateCheckpoint?.seq || 0) + 1
  };
  if (plan.kind === "prompt") return { ...result, prompt: "where" as const };
  if (plan.kind !== "gate") return result;
  const gate = spawnMapObjectRuntime(state, {
    type: U6_OBJ_RED_MOONGATE, frame: U6_MOONGATE_FRAME, x: plan.x, y: plan.y, z: actor.z, amount: plan.quality << 8,
    objectKey: `orb:${U6_OBJ_RED_MOONGATE}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
  });
  refreshWorldObjectIndexes(state);
  return { ...result, added: [{ ...gate }], changed: true };
}

/**
 * The telescope (`common/u6_telescope.ts`, C_27A1_5A97). On the map it must
 * be within a step. The first Use asks "Direction-" and gives the view's
 * place, the telescope's; the answer returns `telescope` for the client to
 * move the view along, and "Done". Nothing in the world changes.
 */
function useTelescope(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean, dir: number | null | undefined) {
  if (dir === null) return null;
  const actor = (character.progress as AvatarProgressRuntime).position;
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const from = onMap ? { x: Number(target.x) | 0, y: Number(target.y) | 0, z: Number(target.z) | 0 } : { ...actor };
  const result = { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, view: from, object_revision: (stateCheckpoint?.seq || 0) + 1 };
  if (dir === undefined) return { ...result, message_text: U6_TELESCOPE_PROMPT_TEXT, prompt: "direction" as const };
  return { ...result, message_text: U6_TELESCOPE_DONE_TEXT, telescope: { ...from, dir } };
}

/**
 * The silver horn (`common/u6_silver_horn.ts`, C_27A1_5BCF). On the map it
 * must be within a step. Each egg it lays is a lasting one on the map, as in
 * the original, and hatches at once. Multiplayer: a serpent in the user's
 * area (the original's loaded creatures) makes it "Not now!", and the edges
 * of the screen are about the user.
 */
function useSilverHorn(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const result = { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, object_revision: (stateCheckpoint?.seq || 0) + 1 };
  if (creatures.creatures.some((c) => c.type === U6_OBJ_SILVER_SERPENT && u6InPlayerAreaRuntime(actor, c.x, c.y, c.z))) {
    return { ...result, message_text: U6_SILVER_HORN_NOT_NOW_TEXT, changed: false };
  }
  const deps = creatureHatchDeps();
  const submissive = deps.submissive({ key: String(character.character_id), ...actor });
  let laid = 0;
  for (let i = 0; i < U6_SILVER_HORN_EGGS; i++) {
    // bp_0a: a serpent's head at (0, 0), standing in for those to come.
    const site = u6SilverHornSiteRuntime(actor, osiRand, (x, y) => creatureCanStand({ type: U6_OBJ_SILVER_SERPENT, frame: 0 }, x, y, actor.z, null));
    if (!site) continue;
    eggObjectSeq += 1;
    const key = `horn:${Date.now().toString(36)}:${eggObjectSeq}`;
    const egg = spawnMapObjectRuntime(state, {
      type: U6_OBJ_EGG, frame: 0, x: site.x, y: site.y, z: actor.z, amount: (U6_SILVER_HORN_EGG_QUAL << 8) | U6_SILVER_HORN_EGG_QUAN,
      objectKey: key, baseTiles: worldBaseTiles()
    });
    const quan = u6SilverHornEmbryoQuanRuntime(osiRand);
    const embryo = spawnMapObjectRuntime(state, {
      type: U6_OBJ_SILVER_SERPENT, frame: 0, x: site.x, y: site.y, z: actor.z, amount: (U6_SILVER_HORN_EMBRYO_QUAL << 8) | quan,
      objectKey: `${key}:embryo`, baseTiles: worldBaseTiles()
    });
    moveObjectIntoContainerRuntime(state, embryo, egg);
    refreshWorldObjectIndexes(state);
    creatureEggsByState.delete(state.worldObjects);
    hatchEggNowRuntime(creatures, {
      key, x: site.x, y: site.y, z: actor.z, qual: U6_SILVER_HORN_EGG_QUAL, quan: U6_SILVER_HORN_EGG_QUAN, local: false,
      embryos: [{ type: U6_OBJ_SILVER_SERPENT, qual: U6_SILVER_HORN_EMBRYO_QUAL, quan, mutant: false }]
    }, submissive, deps);
    laid += 1;
  }
  if (!laid) return { ...result, message_text: U6_SILVER_HORN_NONE_TEXT, changed: false };
  return { ...result, message_text: U6_SILVER_HORN_DONE_TEXT, changed: true };
}

/**
 * The crystal ball (`common/u6_crystal_ball.ts`, C_27A1_5935). On the map it
 * must be within a step. A user whose INTEL fails the roll loses 1 to 10 hit
 * points, and the result is the severity line. Otherwise the result is the
 * latitude prompt, `prompt: "latitude"`: the client asks for the place and
 * shows it, which changes nothing in the world.
 */
function useCrystalBall(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const progress = character.progress as AvatarProgressRuntime;
  const refused = useOutOfRange(target, progress.position, onMap);
  if (refused) return refused;
  const result = { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, object_revision: (stateCheckpoint?.seq || 0) + 1 };
  if (!u6CrystalBallHurtsRuntime(progress.stats.int, osiRand)) {
    return { ...result, message_text: "", lines: [U6_CRYSTAL_BALL_INSTRUCTIONS, "", U6_CRYSTAL_BALL_LATITUDE_TEXT], prompt: "latitude" as const };
  }
  u6LooseHpRuntime(progress.stats, osiRand(1, 10));
  return {
    ...result, message_text: u6SeverityLineRuntime(String(character.name || ""), progress.stats),
    hp: progress.stats.hp, npc_status: progress.stats.npc_status, changed: true
  };
}

/** C_1944_0A43's walk: what a character carries, each container followed by what it holds. */
function carriedObjectsInLinkOrder(characterId: string): WorldObject[] {
  return state.worldObjects.active.filter((obj) => heldByCharacter(obj, characterId))
    .flatMap((obj) => [obj, ...containedObjectsDeepRuntime(state, obj)]);
}

/** The balloon plans (C_27A1_47F3): the four parts carried make a balloon where the user stands. */
function useBalloonPlans(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const carried = carriedObjectsInLinkOrder(String(character.character_id));
  const plan = u6BalloonPlansUseRuntime((type) => carried.find((obj) => (Number(obj.type) & 0x3ff) === type) ?? null);
  const result = { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.lines, object_revision: (stateCheckpoint?.seq || 0) + 1 };
  if (plan.kind === "missing") return result;
  for (const part of plan.parts) deleteWorldObjectRuntime(state, part);
  const balloon = spawnMapObjectRuntime(state, {
    type: U6_OBJ_BALLOON, frame: 0, x: actor.x, y: actor.y, z: actor.z,
    objectKey: `use:${U6_OBJ_BALLOON}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
  });
  refreshWorldObjectIndexes(state);
  return { ...result, inventory_changed: true, added: [{ ...balloon }], changed: true };
}

/**
 * The deflated balloon (C_27A1_49C3), used on the surface or in the
 * Gargoyle lands, carried or on the map: it is inflated at the user's place,
 * then moved to the first cell round it that the balloon may fly over
 * ("Done!"), or left there ("No room!").
 */
function useDeflatedBalloon(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const result = { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: "", object_revision: (stateCheckpoint?.seq || 0) + 1 };
  if (actor.z !== 0 && actor.z !== 5) return { ...result, ok: false, message_text: "Not usable" };
  const room = U6_BALLOON_ROOM_OFFSETS.map(([dx, dy]) => ({ x: actor.x + dx, y: actor.y + dy }))
    .find((cell) => canAvatarStepInto(state, { to_x: cell.x, to_y: cell.y, to_z: actor.z }, "balloon")
      && !state.npcStates.some((npc) => npc.x === cell.x && npc.y === cell.y && npc.z === actor.z));
  deleteWorldObjectRuntime(state, target);
  const at = room ?? actor;
  const balloon = spawnMapObjectRuntime(state, {
    type: U6_OBJ_INFLATED_BALLOON, frame: U6_BALLOON_INFLATED_FRAME, amount: 0, x: at.x, y: at.y, z: actor.z,
    objectKey: `use:${U6_OBJ_INFLATED_BALLOON}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
  });
  refreshWorldObjectIndexes(state);
  return {
    ...result, message_text: room ? "Done!" : "No room!", inventory_changed: !onMap,
    removed: [{ ...target }], added: [{ ...balloon }], changed: true
  };
}

/**
 * A vehicle (C_27A1_5289, `common/u6_vehicle.ts`): Use boards it, and Use of
 * the one the character rides (`target_key: "aboard"`, target null) leaves it
 * beside land, setting it down where it floats (Unboard). A ship is used by
 * its middle, whichever part is chosen; at sea it is left by a skiff it
 * carries, if any.
 */
function useVehicle(target: WorldObject | null, character: ServerCharacterRuntime, onMap: boolean) {
  const progress = character.progress as AvatarProgressRuntime;
  const at = progress.position;
  const riding = progress.vehicle;
  const head = target ? shipHead(target) : null;
  const shown = target ?? vehicleObjectView(riding as U6VehicleRuntime, at);
  const carried = target ? carriedObjectsInLinkOrder(String(character.character_id)) : [];
  const isShip = (Number(shown.type) & 0x3ff) === U6_OBJ_SHIP;
  const plan = u6VehicleUseRuntime({
    type: Number(shown.type), quality: head ? qualityOf(head) : 0, onMap: !target || onMap, own: !target,
    // CLOSE_ENOUGH(1) to the ship's middle; anything else within a step of its nearest tile.
    inReach: !!head && (isShip
      ? onMap && Number(head.z) === at.z && Math.abs(Number(head.x) - at.x) <= 1 && Math.abs(Number(head.y) - at.y) <= 1
      : !useOutOfRange(head, at, onMap)),
    hasDeed: (quality) => carried.some((obj) => (Number(obj.type) & 0x3ff) === U6_OBJ_DEED && qualityOf(obj) === quality),
    // C_27A1_51C4: a walker could step beside it.
    nextToLand: !target && u6LandCheckOffsetsRuntime(riding as U6VehicleRuntime).some(([dx, dy]) =>
      canAvatarStepInto(state, { to_x: at.x + dx, to_y: at.y + dy, to_z: at.z })),
    skiffAboard: progress.stowed_skiffs.length > 0
  });
  const result = {
    ...idleUseResult(shown), ok: plan.kind !== "refuse", message: WORLD_USE_MESSAGE.TEXT,
    message_text: plan.kind === "refuse" ? plan.line : "", object_revision: (stateCheckpoint?.seq || 0) + 1
  };
  if (plan.kind === "refuse") return result;
  if (plan.kind === "unboard") result.added.push(...setVehicleDown(progress));
  if (plan.kind === "unboard_to_skiff") {
    // Unboard(0): the ship stays where it is, and the party boards the skiff there.
    result.added.push(...setVehicleDown(progress));
    progress.vehicle = progress.stowed_skiffs.shift() ?? null;
  }
  if (plan.kind === "board" && head) {
    const middle = isShip ? (Number(head.frame) & 0x3f) >= U6_SHIP_MIDDLE_FRAME_FIRST && (Number(head.frame) & 0x3f) < U6_SHIP_STERN_FRAME_FIRST : true;
    if (!middle) return result; // Board finds no middle: nothing happens.
    // Board: a skiff ridden onto a ship goes aboard it.
    if (riding) progress.stowed_skiffs.unshift(riding);
    const vehicle = u6BoardRuntime({ type: Number(head.type), frame: Number(head.frame), amount: Number(head.amount) });
    const boarded = [head];
    if (isShip) {
      const [bow, stern] = u6ShipPartsRuntime(vehicle.frame).map((part) => activeObjectsAnchoredAt(state, Number(head.x) + part.dx, Number(head.y) + part.dy, Number(head.z))
        .find((obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_SHIP && (Number(obj.frame) & 0x3f) === part.frame) ?? null);
      const kept = (obj: WorldObject | null) => (obj ? { amount: Number(obj.amount) & 0xffff, status: Number(obj.status) & 0xff } : null);
      vehicle.parts = { bow: kept(bow), stern: kept(stern) };
      for (const part of [bow, stern]) if (part) boarded.push(part);
    }
    progress.vehicle = vehicle;
    // Board gives Party[Active] the vehicle's shape; a horse ridden aboard is not kept.
    progress.horse = null;
    progress.position = { x: Number(head.x) | 0, y: Number(head.y) | 0, z: Number(head.z) | 0 };
    for (const obj of boarded) {
      deleteWorldObjectRuntime(state, obj);
      result.removed.push({ ...obj });
    }
  }
  refreshWorldObjectIndexes(state);
  return { ...result, changed: true, position: { ...progress.position }, vehicle: progress.vehicle };
}

/**
 * COMBAT_getHead for a ship part: its tile's terrain flag leads a step to
 * the OBJ_19C there with the opposite flag, its middle. Anything else, or a
 * part with none there, is its own head.
 */
function shipHead(target: WorldObject): WorldObject {
  if ((Number(target.type) & 0x3ff) !== U6_OBJ_SHIP) return target;
  const terrainType = state.worldObjects.terrainType;
  const terrainOf = (obj: WorldObject) => Number(terrainType?.[Number(obj.tile_id) & 0x7ff] ?? 0);
  const step = u6ShipHeadStepRuntime(terrainOf(target));
  if (!step) return target;
  return activeObjectsAnchoredAt(state, Number(target.x) + step.dx, Number(target.y) + step.dy, Number(target.z))
    .find((obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_SHIP && (terrainOf(obj) & step.flag) !== 0) ?? target;
}

/** The vehicle a character rides, as the object it would be where the character is. */
function vehicleObjectView(vehicle: U6VehicleRuntime, at: CellRuntime): WorldObject {
  const type = vehicle.type & 0x3ff;
  return {
    object_key: U6_ABOARD_TARGET_KEY, type, frame: vehicle.frame, amount: vehicle.hp, status: 0,
    tile_id: ((Number(worldBaseTiles()[type]) || 0) + vehicle.frame) & 0xffff, x: at.x, y: at.y, z: at.z
  } as WorldObject;
}

/**
 * Unboard: the vehicle goes back on the map where the character is, and the
 * character is on foot. A ship's bow and stern go back ahead of and behind it.
 */
function setVehicleDown(progress: AvatarProgressRuntime): WorldObject[] {
  const vehicle = progress.vehicle as U6VehicleRuntime;
  const left = u6UnboardObjectRuntime(vehicle);
  const { x, y, z } = progress.position;
  progress.vehicle = null;
  const spawn = (obj: { type: number; frame: number; amount: number; status: number; x: number; y: number }) => spawnMapObjectRuntime(state, {
    ...obj, z, objectKey: `vehicle:${obj.type}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
  });
  const added = [spawn({ ...left, status: U6_UNBOARD_STATUS, x, y })];
  if ((vehicle.type & 0x3ff) === U6_OBJ_SHIP && vehicle.parts) {
    for (const part of u6ShipPartsRuntime(vehicle.frame)) {
      const kept = vehicle.parts[part.role];
      if (kept) added.push(spawn({ type: U6_OBJ_SHIP, frame: part.frame, amount: kept.amount, status: kept.status, x: x + part.dx, y: y + part.dy }));
    }
  }
  return added;
}

/**
 * C_1E0F_1B0E's way for a vehicle: a raft goes with the wind and the water's
 * flow, and the balloon needs wind. Steps on foot, or of a vehicle steered,
 * are as asked.
 */
function vehicleStep(vehicle: U6VehicleRuntime | null, at: CellRuntime, dx: number, dy: number): { dx: number; dy: number; noWind: boolean } {
  const asked = u6DirOfStepRuntime(dx, dy);
  if (!vehicle || asked < 0 || !Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx) > 1 || Math.abs(dy) > 1) return { dx, dy, noWind: false };
  const dir = u6VehicleStepDirRuntime({
    type: vehicle.type, dir: asked, wind: u6WindAtLevelRuntime(state.worldClock.wind_dir, at.z),
    groundTile: state.mapRuntime?.tileAt(at.x, at.y, at.z) || 0
  });
  return dir === null ? { dx, dy, noWind: true } : { dx: U6_DIR_INCR_X[dir], dy: U6_DIR_INCR_Y[dir], noWind: false };
}

/** The movement points a step from `at` takes (C_1E0F_1B0E): by the wind, the flow or the ground. */
function stepPoints(vehicle: U6VehicleRuntime | null, at: CellRuntime, dir: number, riding = false): number {
  return u6StepPointsRuntime({
    type: vehicle ? vehicle.type : riding ? U6_OBJ_HORSE_WITH_RIDER : 0, dir, wind: u6WindAtLevelRuntime(state.worldClock.wind_dir, at.z),
    groundTile: state.mapRuntime?.tileAt(at.x, at.y, at.z) ?? 0,
    objectTiles: findLocObjects(at.x, at.y, at.z).map((obj: WorldObject) => Number(obj.tile_id)),
    terrainOf: (tile) => state.worldObjects.terrainType?.[tile & 0x7ff] ?? 0
  });
}

/** A bell or its pull chain (C_27A1_338D): the client swings the bells in view and rings. */
function useBell(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const refused = useOutOfRange(target, (character.progress as AvatarProgressRuntime).position, onMap);
  if (refused) return refused;
  return { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: "", bell: true, object_revision: (stateCheckpoint?.seq || 0) + 1 };
}

/**
 * An instrument (C_27A1_335A): the client plays a note for each digit typed
 * until another key, with the instrument's sound (`common/u6_instrument.ts`).
 */
function useInstrument(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean, sound: number) {
  const refused = useOutOfRange(target, (character.progress as AvatarProgressRuntime).position, onMap);
  if (refused) return refused;
  return { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: "", prompt: "notes", instrument: sound, object_revision: (stateCheckpoint?.seq || 0) + 1 };
}

/**
 * The vortex cube (C_27A1_5FAC): "No effect" unless it holds the eight
 * moonstone frames, the lenses and the Codex lie in their places and the user
 * stands within five tiles of the Codex. Then "The Codex has vanished!", where
 * the original runs the ending. The ending is not ported, and in a shared
 * world the Codex stays for the other players, so nothing changes here.
 */
/**
 * A powder keg (C_27A1_3B59, `use_powder_keg_runtime.ts`): a keg at frame 0
 * lights, and its fuse burns for three game minutes. One fuse burns at a time
 * in the whole world, as D_2CA4 is one counter.
 */
function usePowderKeg(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const refused = useOutOfRange(target, (character.progress as AvatarProgressRuntime).position, onMap);
  if (refused) return refused;
  const plan = u6PowderKegUseRuntime(Number(target.frame), state.worldClock.powder_fuse !== null);
  if (plan.light) {
    persistObjectFrameRuntime(state, target, 1);
    state.worldClock.powder_fuse = { minutes: U6_POWDER_FUSE_MINUTES, object_key: String(target.object_key) };
  }
  return {
    ...idleUseResult(target), ok: true, target: { ...target }, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.text,
    changed: plan.light, object_revision: (stateCheckpoint?.seq || 0) + 1
  };
}

/**
 * A cannon (C_27A1_3A35, `use_cannon_runtime.ts`): "Fire!", and the ball
 * flies along the cannon's facing to the first actor within five tiles. If it
 * stops short it explodes (not drawn yet). The top thing at its last cell then
 * takes 1 to 60 hit points: a character in the world, or an object whose
 * quantity byte is its hit points, which may break ("`%s broken!", printed by
 * the client from `broken`). NPCs are not hurt (no hit points on the server
 * yet); a broken mirror costs the firing character 10 karma and its client
 * the sound of glass; what a broken object held falls onto its cell; a trap
 * in a broken container does not spring.
 */
/**
 * The latest explosions and cannon shots, for the clock to show players near
 * them (`common/world_effects.ts`). Kept in memory only: a restart starts the
 * numbers again, and clients notice.
 */
const worldEffects: import("../common/world_effects.ts").WorldEffectRuntime[] = [];
let worldEffectSeq = 0;

function noteWorldEffect(effect: import("../common/world_effects.ts").WorldEffectBodyRuntime, by: ServerCharacterRuntime | null): void {
  worldEffects.push({ ...effect, seq: ++worldEffectSeq, by: by ? String(by.character_id) : null });
  if (worldEffects.length > WORLD_EFFECTS_KEPT) worldEffects.shift();
}

/** The effects a character at `place` is near enough to see. */
function worldEffectsSeenFrom(place: { x: number; y: number; z: number } | null | undefined) {
  if (!place) return [];
  return worldEffects.filter((effect) => {
    const at = worldEffectPlaceRuntime(effect);
    return at.z === place.z && Math.max(Math.abs(at.x - place.x), Math.abs(at.y - place.y)) <= WORLD_EFFECT_SIGHT;
  });
}

function useCannon(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const refused = useOutOfRange(target, (character.progress as AvatarProgressRuntime).position, onMap);
  if (refused) return refused;
  const place = worldPlaceOf(target) ?? (character.progress as AvatarProgressRuntime).position;
  const z = place.z;
  const tileFlags = state.worldObjects.tileFlags;
  const flagsAt = (x: number, y: number) => tileFlags?.[(state.mapRuntime?.tileAt(x, y, z) || 0) & 0x7ff] ?? 0;
  const at = (x: number, y: number) => (p: { x?: unknown; y?: unknown; z?: unknown } | null | undefined) => !!p && Number(p.x) === x && Number(p.y) === y && Number(p.z) === z;
  const characterAt = (x: number, y: number) => state.characters.find((c) => characterIsPresent(c) && at(x, y)((c.progress as AvatarProgressRuntime).position)) ?? null;
  const npcAt = (x: number, y: number) => (state.npcStates || []).some(at(x, y));
  const shot = u6CannonShotRuntime(Number(target.frame), place.x, place.y, {
    actorOnTop: (x, y) => !!characterAt(x, y) || npcAt(x, y),
    enters: (x, y, adjacent) => ((adjacent && (flagsAt(x, y) & 0x08) !== 0) || (flagsAt(x, y) & 0x20) === 0)
      && !findLocObjects(x, y, z).some((obj) => ((tileFlags?.[Number(obj.tile_id) & 0x7ff] ?? 0) & 0x20) !== 0)
  });
  const result = {
    ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: U6_CANNON_FIRE_TEXT,
    shot: { from: { x: place.x, y: place.y, z }, aim: { ...shot.aim, z }, to: { ...shot.to, z }, exploded: shot.exploded },
    broken: null as { tile_id: number; glass: boolean } | null, object_revision: (stateCheckpoint?.seq || 0) + 1
  };
  noteWorldEffect({ kind: "shot", shot: result.shot }, character);
  const victim = characterAt(shot.hit.x, shot.hit.y);
  if (victim) {
    u6LooseHpRuntime((victim.progress as AvatarProgressRuntime).stats, osiRand(U6_CANNON_DAMAGE.min, U6_CANNON_DAMAGE.max));
    result.changed = true;
    return result;
  }
  if (npcAt(shot.hit.x, shot.hit.y)) {
    osiRand(U6_CANNON_DAMAGE.min, U6_CANNON_DAMAGE.max);
    return result;
  }
  const top = findLocObjects(shot.hit.x, shot.hit.y, z)[0];
  if (!top || u6QuanTypeRuntime(top.type) !== 0) return result;
  const loss = u6LooseObjectHpRuntime({
    type: Number(top.type), frame: Number(top.frame), amount: Number(top.amount), quanType: 0,
    damage: osiRand(U6_CANNON_DAMAGE.min, U6_CANNON_DAMAGE.max)
  });
  if (loss.kind === "damaged") persistObjectAmountRuntime(state, top, loss.amount);
  if (loss.kind === "broken") {
    result.broken = { tile_id: Number(top.tile_id) & 0xffff, glass: loss.karma > 0 };
    const progress = character.progress as AvatarProgressRuntime;
    progress.karma = u6SubKarmaRuntime(progress.karma, loss.karma);
    if (loss.frame === null) result.removed.push({ ...top });
    breakWorldObject(top, loss.frame);
    refreshWorldObjectIndexes(state);
  }
  result.changed = loss.kind !== "none";
  return result;
}

/** C_0A33_1355's powder keg step, each game minute: the fuse burns down, and at its end the keg goes off. */
function burnPowderFuse(): void {
  const { fuse, detonate } = u6PowderFuseStepRuntime(state.worldClock.powder_fuse, 1);
  state.worldClock.powder_fuse = fuse;
  if (detonate === null) return;
  const keg = followObjectKey(detonate);
  if (keg) detonatePowderKeg(keg);
}

/**
 * The object a key named, wherever it went: taking a saved object makes a
 * clone with a new key that records the old one (`source_object_key`), where
 * the original's object number stays the same.
 */
function followObjectKey(key: string): WorldObject | null {
  let wanted = key;
  for (let depth = 0; depth < 16; depth++) {
    const obj = state.worldObjects.active.find((o: WorldObject) => String(o.object_key) === wanted);
    if (obj) return obj;
    const clone = state.worldObjects.active.find((o: WorldObject) => String(o.source_object_key || "") === wanted);
    if (!clone) return null;
    wanted = String(clone.object_key);
  }
  return null;
}

/**
 * Where an object is in the world: its own place on the map, else that of
 * whatever holds it (Detonate's GetAssoc walk to an object on the map).
 */
function worldPlaceOf(obj: WorldObject): CellRuntime | null {
  let at: WorldObject | undefined = obj;
  for (let depth = 0; at && depth < 64; depth++) {
    if (coordUseOfStatus(at.status) === OBJ_COORD_USE_LOCXYZ) return { x: Number(at.x) | 0, y: Number(at.y) | 0, z: Number(at.z) | 0 };
    const holder: string = String(at.holder_key || at.holder_id || "");
    if (at.holder_kind === "npc") {
      const pc = state.characters.find((c) => String(c.character_id) === holder);
      if (pc) return { ...(pc.progress as AvatarProgressRuntime).position };
      const npc = actorPlaceRuntime(Number(holder));
      return npc ? { x: npc.x, y: npc.y, z: npc.z } : null;
    }
    if (at.holder_kind !== "object") return null;
    at = state.worldObjects.active.find((o: WorldObject): boolean => String(o.object_key) === holder);
  }
  return null;
}

/** Characters in the world who see the place: within the 11 by 11 map view round them. */
function charactersSeeing(place: CellRuntime): ServerCharacterRuntime[] {
  return state.characters.filter((c) => {
    if (!characterIsPresent(c)) return false;
    const at = (c.progress as AvatarProgressRuntime).position;
    return at.z === place.z && Math.abs(at.x - place.x) <= 5 && Math.abs(at.y - place.y) <= 5;
  });
}

/**
 * Detonate (C_27A1_3D2B): the keg is deleted, the explosion at its place
 * takes OSI_rand(1, 60) hit points from each character it reaches, and
 * AfterExplosion (C_27A1_3BE1) sets off the kegs round it and blows up the
 * doors. Characters who see a door blown up read "The door is blown up!".
 * NPCs are not hurt (they have no hit points on the server yet).
 */
function detonatePowderKeg(keg: WorldObject): void {
  const place = worldPlaceOf(keg);
  deleteWorldObjectRuntime(state, keg);
  refreshWorldObjectIndexes(state);
  if (!place) return;
  noteWorldEffect({ kind: "explosion", at: { x: place.x, y: place.y, z: place.z }, tile: U6_TILE_EXPLOSION }, null);
  for (const victim of explosionVictims(place, state.characters.filter(characterIsPresent))) {
    u6LooseHpRuntime(victim.stats, clockOsiRand(U6_POWDER_KEG_DAMAGE.min, U6_POWDER_KEG_DAMAGE.max));
  }
  afterExplosion(place);
}

/** AfterExplosion (C_27A1_3BE1): sets off the kegs round the place and blows up the doors there. */
function afterExplosion(place: CellRuntime): void {
  for (const cell of u6AfterExplosionCellsRuntime(place.x, place.y)) {
    const other = searchTypeAt(cell.x, cell.y, place.z, U6_OBJ_POWDER_KEG);
    if (other) {
      persistObjectFrameRuntime(state, other, 1);
      detonatePowderKeg(other);
    }
    const door = u6BlownDoorRuntime((type) => searchTypeAt(cell.x, cell.y, place.z, type));
    if (door) {
      deleteWorldObjectRuntime(state, door);
      refreshWorldObjectIndexes(state);
      for (const c of charactersSeeing(place)) pushAvatarConsoleLineRuntime(c.progress as AvatarProgressRuntime, "The door is blown up!");
    }
  }
}

function useVortexCube(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const at = (place: { x: number; y: number; z: number }, type: number) => !!searchTypeAt(place.x, place.y, place.z, type);
  const works = u6VortexCubeWorksRuntime({
    frames: containedObjectsInFindInvOrderRuntime(state, target).map((obj: WorldObject) => Number(obj.frame) | 0),
    hasBritannianLens: at(U6_VORTEX_BRITANNIAN_LENS_PLACE, U6_OBJ_BRITANNIAN_LENS),
    hasGargoyleLens: at(U6_VORTEX_GARGOYLE_LENS_PLACE, U6_OBJ_GARGOYLE_LENS),
    hasCodex: at(U6_VORTEX_CODEX_PLACE, U6_OBJ_CODEX),
    viewX: actor.x,
    viewY: actor.y
  });
  if (!works) return { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.NO_EFFECT, message_text: "No effect", object_revision: (stateCheckpoint?.seq || 0) + 1 };
  return { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: U6_VORTEX_CODEX_VANISHED_TEXT, ending: true, object_revision: (stateCheckpoint?.seq || 0) + 1 };
}

/**
 * A peer gem (C_27A1_319F): the client draws the peer map round the user
 * (`common/u6_peer.ts`), and one gem is used up (SetQuan, or DeleteObj for
 * the last). Nothing is printed after the name.
 */
function usePeerGem(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const remains = useUpOneRuntime(state, target);
  refreshWorldObjectIndexes(state);
  return {
    ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: "", target: { ...target },
    peer: { x: actor.x, y: actor.y, z: actor.z }, consumed: !remains, used_up: !remains, inventory_changed: !onMap,
    removed: onMap && !remains ? [{ ...target }] : [], changed: true, object_revision: (stateCheckpoint?.seq || 0) + 1
  };
}

/**
 * A moonstone (C_27A1_3425): on open ground it is buried where the user
 * stands, "buried.", and its moongate will rise there (D_2C74); elsewhere
 * "Cannot be buried here!". Either follows the name directly.
 */
function useMoonstone(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const refused = useOutOfRange(target, actor, onMap);
  if (refused) return refused;
  const result = { ...idleUseResult(target), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_directly: true };
  if (!isU6MoonstoneBurialTileRuntime(state.mapRuntime.tileAt(actor.x, actor.y, actor.z))) {
    return { ...result, message_text: "Cannot be buried here!", object_revision: (stateCheckpoint?.seq || 0) + 1 };
  }
  state.worldClock.moonstones[Number(target.frame) & 7] = { x: actor.x, y: actor.y, z: actor.z };
  moveObjectToMapRuntime(state, target, actor);
  state.worldObjects.active.sort(compareLegacyWorldObjectOrder);
  refreshWorldObjectIndexes(state);
  return {
    ...result, message_text: "buried.", target: { ...target }, inventory_changed: !onMap, moved: [{ ...target }], changed: true,
    object_revision: (stateCheckpoint?.seq || 0) + 1
  };
}

function useDigTool(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean, dir: number | null | undefined) {
  if (dir === null) return null;
  const actor = (character.progress as AvatarProgressRuntime).position;
  const revision = () => (stateCheckpoint?.seq || 0) + 1;
  const idle = { target: { ...target }, search: false, found: [], trap: null, consumed: false, used_up: false, inventory_changed: false };
  if (onMap) {
    const anchor = nearestFootprintCell(target, actor);
    if (anchor.z !== actor.z || Math.abs(anchor.x - actor.x) > 1 || Math.abs(anchor.y - actor.y) > 1) {
      return { ...idle, ok: false, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!", changed: false, object_revision: revision() };
    }
  }
  const plan = u6DigUseRuntime({
    readied: !onMap && coordUseOfStatus(target.status) === OBJ_COORD_USE_EQUIP,
    dir, x: actor.x, y: actor.y, z: actor.z,
    tileAt: (x, y, z) => state.mapRuntime?.tileAt(x, y, z) || 0,
    holeAt: (x, y, z) => activeObjectsAnchoredAt(state, x, y, z).some((obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_DUG_HOLE),
    rand: osiRand
  });
  const result = { ...idle, ok: true, message: WORLD_USE_MESSAGE.TEXT, changed: false, object_revision: revision() };
  if (plan.kind === "text") return { ...result, message_text: plan.text };
  if (plan.kind === "prompt") return { ...result, message_text: plan.text, prompt: "direction" as const };
  const added: WorldObject[] = [];
  if (plan.spawn) {
    added.push(spawnMapObjectRuntime(state, {
      type: plan.spawn.type, frame: 0, x: plan.spawn.x, y: plan.spawn.y, z: plan.spawn.z, amount: plan.spawn.amount,
      objectKey: `dig:${plan.spawn.type}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
    }));
    refreshWorldObjectIndexes(state);
  }
  return {
    ...result, message_text: plan.text, direction: plan.direction,
    added: added.map((obj) => ({ ...obj })), removed: [], changed: added.length > 0
  };
}

/** C_27A1_3832's SelectRange: how far "On whom: " may reach. */
const POTION_SELECT_RANGE = 7;

/**
 * C_27A1_3832: a potion. Without `whom` it asks "On whom: "; `whom` is the
 * cell chosen, on the drinker's level. A character standing there gets the
 * effect (every player character is under player control, so other players'
 * characters count, as party members do in the original); with none there
 * `whom` comes back null and nothing changes: the client names what it
 * selected and prints the original's "nothing" or "No effect". Null for a
 * `whom` that is not a cell within reach.
 */
function usePotion(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean, whom: unknown) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const revision = () => (stateCheckpoint?.seq || 0) + 1;
  const idle = {
    target: { ...target }, search: false, found: [], trap: null, consumed: false, used_up: false, inventory_changed: false,
    removed: [] as WorldObject[], changed: false
  };
  if (onMap) {
    const anchor = nearestFootprintCell(target, actor);
    if (anchor.z !== actor.z || Math.abs(anchor.x - actor.x) > 1 || Math.abs(anchor.y - actor.y) > 1) {
      return { ...idle, ok: false, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!", object_revision: revision() };
    }
  }
  const result = { ...idle, ok: true, message: WORLD_USE_MESSAGE.TEXT, object_revision: revision() };
  if (whom === undefined) return { ...result, message_text: U6_POTION_PROMPT_TEXT, prompt: "whom" as const };
  const cell = whom && typeof whom === "object" ? whom as { x?: unknown; y?: unknown } : null;
  const x = Number(cell?.x);
  const y = Number(cell?.y);
  if (!Number.isInteger(x) || !Number.isInteger(y)
    || Math.abs(x - actor.x) > POTION_SELECT_RANGE || Math.abs(y - actor.y) > POTION_SELECT_RANGE) return null;
  const drinker = charactersInWorld(character).find((c) => {
    const at = (c.progress as AvatarProgressRuntime).position;
    return at.x === x && at.y === y && at.z === actor.z;
  });
  if (!drinker) return { ...result, whom: null, message_text: "" };
  const progress = drinker.progress as AvatarProgressRuntime;
  const outcome = u6PotionUseRuntime({ frame: Number(target.frame), whom: { name: String(drinker.name || ""), stats: progress.stats }, rand: osiRand });
  if (outcome.stats) progress.stats = outcome.stats;
  if (outcome.consumed) {
    deleteWorldObjectRuntime(state, target);
    refreshWorldObjectIndexes(state);
  }
  return {
    ...result,
    whom: { character_id: String(drinker.character_id), name: outcome.whomText, hp: progress.stats.hp, npc_status: progress.stats.npc_status, invisible: progress.stats.invisible },
    message_text: outcome.lines.at(-1) ?? "", lines: outcome.lines,
    show_hit: outcome.showHit, halo: outcome.halo, xray: outcome.xray,
    consumed: outcome.consumed, used_up: outcome.consumed, inventory_changed: outcome.consumed && !onMap,
    removed: outcome.consumed && onMap ? [{ ...target }] : [], changed: outcome.consumed || !!outcome.stats
  };
}

/**
 * C_27A1_2FD1: Use on a torch. A lit one burns out; an unlit one is lit and,
 * from the bag, readied in a free hand. Of a stack, one torch is split off:
 * on the map it is lit where the stack lies, carried it is readied lit.
 */
function useTorch(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const characterId = String(character.character_id);
  const actor = (character.progress as AvatarProgressRuntime).position;
  const revision = () => (stateCheckpoint?.seq || 0) + 1;
  const idle = {
    target: { ...target }, search: false, found: [], trap: null, consumed: false, used_up: false,
    inventory_changed: false, added: [] as WorldObject[], removed: [] as WorldObject[], changed: false
  };
  if (onMap) {
    const anchor = nearestFootprintCell(target, actor);
    if (anchor.z !== actor.z || Math.abs(anchor.x - actor.x) > 1 || Math.abs(anchor.y - actor.y) > 1) {
      return { ...idle, ok: false, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!", object_revision: revision() };
    }
  }
  const equipment = u6EquipmentLayoutRuntime(readiedObjectsOf(characterId), (obj) => Number(obj.tile_id) & 0xffff);
  const plan = u6TorchUsePlanRuntime({
    status: target.status, amount: target.amount,
    handsFull: equipment[U6_SLOT_RIGHT_HAND] !== null && equipment[U6_SLOT_LEFT_HAND] !== null
  });
  const result = { ...idle, ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.lines[1], lines: plan.lines, object_revision: revision() };
  if (plan.kind === "no_free_hand") return result;
  if (plan.kind === "burned_out") {
    deleteWorldObjectRuntime(state, target);
    refreshWorldObjectIndexes(state);
    return { ...result, inventory_changed: !onMap, removed: onMap ? [{ ...target }] : [], changed: true };
  }
  let torch = target;
  const added: WorldObject[] = [];
  if (plan.split) {
    // SetQuan(stack, quan - 1), then one torch: AddObj at the stack's cell, or AddInvObj(OBJ_05A, EQUIP, 1, actor).
    const amount = Number(target.amount) & 0xffff;
    persistObjectAmountRuntime(state, target, (amount & 0xff00) | (((amount & 0xff) - 1) & 0xff));
    torch = onMap
      ? spawnMapObjectRuntime(state, {
        type: U6_OBJ_TORCH, frame: Number(target.frame) & 0x3f, x: Number(target.x), y: Number(target.y), z: Number(target.z),
        amount: (amount & 0xff00) | 1, objectKey: `use:${U6_OBJ_TORCH}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
      })
      : addInventoryObjectRuntime(state, {
        characterId, type: U6_OBJ_TORCH, coordUse: OBJ_COORD_USE_EQUIP, amount: 1, baseTiles: worldBaseTiles(),
        objectKey: `inv:use-${U6_OBJ_TORCH}:${characterId}:${nodeCrypto.randomUUID()}`
      });
    if (onMap) added.push(torch);
  } else if (plan.ready) {
    persistObjectCoordUseRuntime(state, torch, OBJ_COORD_USE_EQUIP);
  }
  // SetLit, SetFrame(1), SetQuan(200).
  torch.status = (Number(torch.status) | U6_OBJ_STATUS_LIT) & 0xff;
  persistObjectAmountRuntime(state, torch, u6LitTorchAmountRuntime(torch.amount));
  persistObjectFrameRuntime(state, torch, U6_TORCH_LIT_FRAME);
  refreshWorldObjectIndexes(state);
  return {
    ...result, target: { ...target }, torch: { ...torch },
    added: added.map((obj) => ({ ...obj })), inventory_changed: !onMap, changed: true
  };
}

/** FindInv(actor): what a character holds itself, readied or not (not inside a container), in inventory order. */
function heldObjectsOf(characterId: string): WorldObject[] {
  return state.worldObjects.active.filter((obj) => heldByCharacter(obj, characterId)).sort(compareLegacyWorldObjectOrder);
}

/** What a character has readied, in inventory order (the order C_155D_07E0 fills the slots in). */
function readiedObjectsOf(characterId: string): WorldObject[] {
  return state.worldObjects.active
    .filter((obj) => heldByCharacter(obj, characterId) && coordUseOfStatus(obj.status) === OBJ_COORD_USE_EQUIP)
    .sort(compareLegacyWorldObjectOrder);
}

/**
 * C_155D_144B, "Ready-": a bag object goes to its paperdoll slot. A torch is
 * split off its stack. `message_text` is the line after the name, or "".
 */
function readyHeldObject(target: WorldObject, character: ServerCharacterRuntime) {
  const characterId = String(character.character_id);
  const plan = readyPlanFor(target, character);
  const revision = (stateCheckpoint?.seq || 0) + 1;
  if (!plan.ok) return { ok: false, message_text: plan.text, inventory_changed: false, changed: false, object_revision: revision };
  if (plan.splitTorch) {
    // SubQuan(obj, 1), DeleteObj at 0, then AddInvObj(OBJ_05A, EQUIP, 1, actor).
    const amount = Number(target.amount) & 0xffff;
    if ((amount & 0xff) <= 1) deleteWorldObjectRuntime(state, target);
    else persistObjectAmountRuntime(state, target, (amount & 0xff00) | ((amount & 0xff) - 1));
    addInventoryObjectRuntime(state, {
      characterId, type: U6_OBJ_TORCH, coordUse: OBJ_COORD_USE_EQUIP, amount: 1, baseTiles: worldBaseTiles(),
      objectKey: `inv:ready-${U6_OBJ_TORCH}:${characterId}:${nodeCrypto.randomUUID()}`
    });
  } else {
    persistObjectCoordUseRuntime(state, target, OBJ_COORD_USE_EQUIP);
  }
  refreshWorldObjectIndexes(state);
  const halo = applyWornMagicEffect(target, character, true);
  return { ok: true, message_text: "", inventory_changed: true, changed: true, object_revision: revision, ...(halo ? { halo } : {}) };
}

/**
 * C_155D_144B / C_155D_16E7: readying the invisibility ring makes the wearer
 * invisible, and taking it off (unready, drop, give) ends that. The storm
 * cloak's SpellFx[13] is not modelled. Returns whether the halo plays.
 */
function applyWornMagicEffect(target: WorldObject, character: ServerCharacterRuntime, readied: boolean): boolean {
  const effect = u6WornMagicEffectRuntime(target.type, readied);
  if (!effect) return false;
  const progress = character.progress as AvatarProgressRuntime;
  if (effect.invisible !== null) progress.stats = { ...progress.stats, invisible: effect.invisible };
  return effect.halo;
}

/** C_155D_144B's checks for readying `target` from the character's bag. */
function readyPlanFor(target: WorldObject, character: ServerCharacterRuntime) {
  const progress = character.progress as AvatarProgressRuntime;
  const typeWeights = state.worldObjects.typeWeights;
  const readied = readiedObjectsOf(String(character.character_id));
  const type = Number(target.type) & 0x3ff;
  return u6ReadyPlanRuntime({
    type, tile: Number(target.tile_id) & 0xffff,
    typeWeight: Number(typeWeights?.[type]) || 0,
    weightEquip: readied.reduce((sum, obj) => sum + (Number(typeWeights?.[Number(obj.type) & 0x3ff]) || 0), 0),
    strength: progress.stats.str,
    equipment: u6EquipmentLayoutRuntime(readied, (obj) => Number(obj.tile_id) & 0xffff)
  });
}

/** C_155D_1738, "Unready-": a readied object goes back to the bag. */
function unreadyHeldObject(target: WorldObject, character: ServerCharacterRuntime) {
  const characterId = String(character.character_id);
  const plan = u6UnreadyPlanRuntime({
    type: Number(target.type), frame: Number(target.frame),
    // FindInvType(actor, OBJ_05A, 0): a quality-0 torch held directly, this one included.
    torchInInventory: state.worldObjects.active.some((obj) => heldByCharacter(obj, characterId)
      && (Number(obj.type) & 0x3ff) === U6_OBJ_TORCH && qualityOf(obj) === 0)
  });
  const revision = (stateCheckpoint?.seq || 0) + 1;
  switch (plan.kind) {
    case "stuck":
      return { ok: false, message_text: plan.text, inventory_changed: false, changed: false, object_revision: revision };
    case "burned_out":
      deleteWorldObjectRuntime(state, target);
      break;
    case "restack_torch":
      deleteWorldObjectRuntime(state, target);
      giveInventoryObjectRuntime(state, {
        characterId, type: U6_OBJ_TORCH, baseTiles: worldBaseTiles(),
        objectKey: `inv:unready-${U6_OBJ_TORCH}:${characterId}:${nodeCrypto.randomUUID()}`
      });
      break;
    case "to_bag":
      persistObjectCoordUseRuntime(state, target, OBJ_COORD_USE_INVEN);
      break;
  }
  refreshWorldObjectIndexes(state);
  const halo = plan.kind === "to_bag" && applyWornMagicEffect(target, character, false);
  return {
    ok: true, message_text: plan.kind === "burned_out" ? plan.text : "", inventory_changed: true, changed: true, object_revision: revision,
    ...(halo ? { halo } : {})
  };
}

/** FindLoc(x, y, z) .. NextLoc(): the objects lying on a cell, top first. */
function findLocObjects(x: number, y: number, z: number): WorldObject[] {
  return activeObjectsAnchoredAt(state, x, y, z)
    .filter((obj: WorldObject) => coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ)
    .sort(compareLegacyWorldObjectOrder)
    .reverse();
}

/** __SearchTypeAt (C_27A1_3E21): the first object of a type on a cell. */
function searchTypeAt(x: number, y: number, z: number, type: number): WorldObject | null {
  return findLocObjects(x, y, z).find((obj) => (Number(obj.type) & 0x3ff) === type) ?? null;
}

/**
 * FindLoc(x, y, z) .. NextLoc() with the objects that reach over the cell
 * from the right or below (D_0658 nonzero): a double-width tile anchored at
 * x + 1, a double-height one at y + 1, a double one at both. Top first within
 * each row, the cell's row before the one below.
 */
function findLocCoveringObjects(x: number, y: number, z: number): Array<{ obj: WorldObject; anchored: boolean }> {
  const flags = state.worldObjects.tileFlags;
  const reaches = (obj: WorldObject, bits: number) => ((flags?.[Number(obj.tile_id) & 0x7ff] ?? 0) & bits) === bits;
  const row = (y0: number, wanted: Array<{ dx: number; bits: number }>) => wanted
    .flatMap(({ dx, bits }) => activeObjectsAnchoredAt(state, x + dx, y0, z)
      .filter((obj: WorldObject) => coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && (bits === 0 || reaches(obj, bits)))
      .map((obj: WorldObject) => ({ obj, anchored: bits === 0 })))
    .sort((a, b) => compareLegacyWorldObjectOrder(b.obj, a.obj));
  return [...row(y, [{ dx: 0, bits: 0 }, { dx: 1, bits: 0x80 }]), ...row(y + 1, [{ dx: 0, bits: 0x40 }, { dx: 1, bits: 0xc0 }])];
}

/**
 * C_0A33_121A for the whole world rather than the party's area: as an hour
 * begins, a blue moongate stands on each buried moonstone's place while a
 * moon is up, and the gates go when both moons are down. A gate whose
 * moonstone has been dug up goes too, as the original's does once its area
 * is left. The original would also raise one at 0, 0, 0 for a stone not
 * buried, when the party's area reaches that corner of the sea; none is.
 */
function syncMoongates(): void {
  const clock = state.worldClock;
  const open = u6MoongatesOpenRuntime(u6MoonsRuntime(clock.date_d, clock.time_h));
  const places = open ? clock.moonstones.filter(isU6MoonstoneBuriedRuntime) : [];
  const ours = (obj: WorldObject) => String(obj.object_key).startsWith("moongate:");
  let changed = false;
  for (const gate of state.worldObjects.active.filter((obj: WorldObject) => ours(obj) && (Number(obj.type) & 0x3ff) === U6_OBJ_MOONGATE)) {
    if (places.some((p) => p.x === Number(gate.x) && p.y === Number(gate.y) && p.z === Number(gate.z))) continue;
    deleteWorldObjectRuntime(state, gate);
    changed = true;
  }
  if (changed) refreshWorldObjectIndexes(state);
  for (const p of places) {
    if (searchTypeAt(p.x, p.y, p.z, U6_OBJ_MOONGATE)) continue;
    spawnMapObjectRuntime(state, {
      type: U6_OBJ_MOONGATE, frame: U6_MOONGATE_FRAME, x: p.x, y: p.y, z: p.z,
      objectKey: `moongate:${p.x}:${p.y}:${p.z}`, baseTiles: worldBaseTiles()
    });
    refreshWorldObjectIndexes(state);
    changed = true;
  }
}

/**
 * C_1E0F_184D after a step (`step_trigger_runtime.ts`): a moongate takes the
 * character away (PartyTeleport, which also closes a red gate it stood in),
 * an entrance or hole takes it a level down or up (C_101C_089E).
 */
function stepTrigger(character: ServerCharacterRuntime): boolean {
  const progress = character.progress as AvatarProgressRuntime;
  const at = { ...progress.position };
  const clock = state.worldClock;
  const trigger = u6StepTriggerRuntime({
    at,
    objects: findLocCoveringObjects(at.x, at.y, at.z).map(({ obj, anchored }) => ({
      type: Number(obj.type), frame: Number(obj.frame), quality: qualityOf(obj), x: Number(obj.x), y: Number(obj.y), anchored
    })),
    hour: clock.time_h, minute: clock.time_m, moons: u6MoonsRuntime(clock.date_d, clock.time_h), moonstones: clock.moonstones
  });
  if (!trigger) return false;
  if (trigger.kind === "gate") {
    const red = searchTypeAt(at.x, at.y, at.z, U6_OBJ_RED_MOONGATE);
    if (red) {
      deleteWorldObjectRuntime(state, red);
      refreshWorldObjectIndexes(state);
    }
  }
  progress.position = { ...trigger.to };
  return true;
}

function dropCellAt(x: number, y: number, z: number): { top: WorldObject | null; surface: boolean } {
  const flags2 = state.worldObjects.tileFlags2;
  const terrain = state.worldObjects.terrainType;
  const cell = findLocObjects(x, y, z);
  const tile = (obj: WorldObject) => Number(obj.tile_id) & 0x7ff;
  return {
    top: cell[0] || null,
    surface: u6CellHasSurfaceRuntime(cell.map((obj: WorldObject) => ({
      surface: ((flags2?.[tile(obj)] ?? 0) & 0x02) !== 0,
      impassable: ((terrain?.[tile(obj)] ?? 0) & 0x02) !== 0
    })))
  };
}

/** An actor (the caller, an NPC or a present player) stands on the cell: FindLoc's `< 0x100` test. */
function actorStandsAt(character: ServerCharacterRuntime, x: number, y: number, z: number): boolean {
  const at = (p: { x?: unknown; y?: unknown; z?: unknown } | null | undefined) => !!p && Number(p.x) === x && Number(p.y) === y && Number(p.z) === z;
  return at((character.progress as AvatarProgressRuntime).position)
    || state.npcStates.some(npc => at(npc))
    || state.presence.some(row => at({ x: row.map_x, y: row.map_y, z: row.map_z }));
}

/** Use of a map mechanism (`use_mechanism_runtime.ts`): the passthroughs. */
/** The Use response fields a mechanism never sets. */
type MechanismUseIdleRuntime = { search: false; found: never[]; trap: null; consumed: false; used_up: false; inventory_changed: false };

function useMechanismObject(target: WorldObject, character: ServerCharacterRuntime) {
  const actor = (character.progress as AvatarProgressRuntime).position;
  const revision = () => (stateCheckpoint?.seq || 0) + 1;
  const idle: MechanismUseIdleRuntime = { search: false, found: [], trap: null, consumed: false, used_up: false, inventory_changed: false };
  const anchor = nearestFootprintCell(target, actor);
  if (anchor.z !== actor.z || Math.abs(anchor.x - actor.x) > 1 || Math.abs(anchor.y - actor.y) > 1) {
    return { ...idle, ok: false, target: { ...target }, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!", changed: false, object_revision: revision() };
  }
  const z = Number(target.z) | 0;
  if ((Number(target.type) & 0x3ff) === U6_OBJ_CRANK) return useCrankObject(target, character, idle, revision);
  if (!isU6PassthroughTypeRuntime(target.type)) return useLeverObject(target, character, idle, revision);
  const plan = slidePassthrough(target, (x, y) => actorStandsAt(character, x, y, z));
  return {
    ...idle, ok: plan.change !== null, target: { ...target }, message: plan.change ? WORLD_USE_MESSAGE.TEXT : WORLD_USE_MESSAGE.NOT_NOW, message_text: plan.text,
    changed: plan.change !== null, object_revision: revision()
  };
}

/** C_27A1_5DF2: the passthrough slides open or shut, moving and changing frame. */
function slidePassthrough(target: WorldObject, actorAt: (x: number, y: number) => boolean) {
  const plan = u6PassthroughUseRuntime({
    type: Number(target.type), frame: Number(target.frame), x: Number(target.x) | 0, y: Number(target.y) | 0, actorAt
  });
  if (plan.change) {
    target.x = plan.change.x & 0x3ff;
    target.y = plan.change.y & 0x3ff;
    persistObjectFrameRuntime(state, target, plan.change.frame);
    refreshWorldObjectIndexes(state);
  }
  return plan;
}

/** C_27A1_4479 / C_27A1_4672: a lever or switch raises or lowers every barrier at its markers on the level. */
function useLeverObject(
  target: WorldObject, character: ServerCharacterRuntime,
  idle: MechanismUseIdleRuntime,
  revision: () => number
) {
  const z = Number(target.z) | 0;
  const quality = qualityOf(target);
  // SearchArea(0, 0, 0x3ff, 0x3ff) walks every object on the level in Link order.
  const markers = state.worldObjects.active
    .filter((obj) => (Number(obj.type) & 0x3ff) === U6_OBJ_MECHANISM_MARKER && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ
      && (Number(obj.z) | 0) === z && qualityOf(obj) === quality)
    .sort(compareLegacyWorldObjectOrder)
    .map((obj) => ({ x: Number(obj.x) | 0, y: Number(obj.y) | 0, frame: Number(obj.frame) | 0 }));
  const plan = u6LeverUseRuntime<WorldObject>({
    type: Number(target.type), quality, markers,
    findAt: (x, y, type) => activeObjectsAnchoredAt(state, x, y, z).find((obj: WorldObject) => (Number(obj.type) & 0x3ff) === type) ?? null,
    actorAt: (x, y) => actorStandsAt(character, x, y, z)
  });
  persistObjectFrameRuntime(state, target, (Number(target.frame) ^ 1) & 0x3f);
  const added: WorldObject[] = [];
  const removed: string[] = [];
  for (const change of plan.changes) {
    if (change.kind === "delete") {
      removed.push(String(change.obj.object_key || ""));
      deleteWorldObjectRuntime(state, change.obj);
    } else {
      added.push(spawnMapObjectRuntime(state, {
        type: change.type, frame: change.frame, x: change.x, y: change.y, z,
        objectKey: `mech:${change.type}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
      }));
    }
  }
  refreshWorldObjectIndexes(state);
  return {
    ...idle, ok: true, target: { ...target }, message: WORLD_USE_MESSAGE.TEXT, message_text: plan.text,
    added: added.map((obj) => ({ ...obj })), removed, changed: true, object_revision: revision()
  };
}

/** How far from its crank a drawbridge tile may be (ScummVM looks one tile aside and up to five down). */
const CRANK_REACH = 8;

/**
 * C_27A1_433D: a crank lowers or raises its drawbridge (C_27A1_3F47). The
 * original takes the first bridge tile of the crank's quality anywhere on the
 * level, and every bridge has quality 0, so a second bridge's crank would work
 * the first one; as in ScummVM, the server takes the bridge next to the crank.
 */
function useCrankObject(
  target: WorldObject, character: ServerCharacterRuntime, idle: MechanismUseIdleRuntime, revision: () => number
) {
  const z = Number(target.z) | 0;
  const cx = Number(target.x) | 0;
  const cy = Number(target.y) | 0;
  const quality = qualityOf(target);
  const isBridge = (obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_DRAWBRIDGE;
  const found = state.worldObjects.active
    .filter((obj) => isBridge(obj) && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && (Number(obj.z) | 0) === z
      && qualityOf(obj) === quality
      && Math.max(Math.abs((Number(obj.x) | 0) - cx), Math.abs((Number(obj.y) | 0) - cy)) <= CRANK_REACH)
    .sort((a, b) => ((Number(a.y) | 0) - (Number(b.y) | 0)) || ((Number(a.x) | 0) - (Number(b.x) | 0)))[0];
  const result = { ...idle, target: { ...target }, message: WORLD_USE_MESSAGE.TEXT, object_revision: revision() };
  if (!found) return { ...result, ok: false, message_text: U6_NO_DRAWBRIDGE_TEXT, added: [], removed: [], changed: false };
  const bridgeAt = (x: number, y: number) => activeObjectsAnchoredAt(state, x, y, z).find(isBridge) ?? null;
  const plan = u6DrawbridgeUseRuntime({
    piece: { x: Number(found.x) | 0, y: Number(found.y) | 0, frame: Number(found.frame) | 0, quality },
    pieceAt: (x, y) => bridgeAt(x, y) !== null,
    occupiedAt: (x, y) => activeObjectsAnchoredAt(state, x, y, z).some((obj: WorldObject) => !isBridge(obj)) || actorStandsAt(character, x, y, z),
    tileAt: (x, y) => state.mapRuntime?.tileAt(x, y, z) ?? 0
  });
  const removed: string[] = [];
  for (const cell of plan.deletes) {
    const piece = bridgeAt(cell.x, cell.y);
    if (!piece) continue;
    removed.push(String(piece.object_key || ""));
    deleteWorldObjectRuntime(state, piece);
  }
  const added = plan.adds.map((piece) => spawnMapObjectRuntime(state, {
    type: U6_OBJ_DRAWBRIDGE, frame: piece.frame, x: piece.x, y: piece.y, z, amount: (piece.quality & 0xff) << 8,
    objectKey: `mech:${U6_OBJ_DRAWBRIDGE}:${nodeCrypto.randomUUID()}`, baseTiles: worldBaseTiles()
  }));
  const changed = added.length > 0 || removed.length > 0;
  if (changed) refreshWorldObjectIndexes(state);
  return {
    ...result, ok: changed, message_text: plan.text,
    added: added.map((obj) => ({ ...obj })), removed, changed
  };
}

/** Characters in the world: the caller, and others whose players are present. */
function charactersInWorld(caller: ServerCharacterRuntime): ServerCharacterRuntime[] {
  return state.characters.filter((c) => c === caller || characterIsPresent(c));
}

/** A player's session reports the character where it stands: it is in the world. */
function characterIsPresent(c: ServerCharacterRuntime): boolean {
  const at = (c.progress as AvatarProgressRuntime | undefined)?.position;
  return !!at && state.presence.some((row) => row.user_id === String(c.user_id) && row.map_x === at.x && row.map_y === at.y && row.map_z === at.z);
}

// ---------------------------------------------------------------- creatures

/** The world's creatures (`creature_runtime.ts`): hatched from eggs about the players, in memory only. */
const creatures = createCreatureStoreRuntime();
/** The eggs on the map with what is in them, read once for each world object state. */
const creatureEggsByState = new WeakMap<object, CreatureEggRuntime[]>();

function creatureEggs(): CreatureEggRuntime[] {
  const objects = state.worldObjects;
  const known = creatureEggsByState.get(objects);
  if (known) return known;
  const eggs: CreatureEggRuntime[] = objects.active
    .filter((obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_EGG && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ)
    .map((egg: WorldObject) => ({
      key: String(egg.object_key), x: Number(egg.x), y: Number(egg.y), z: Number(egg.z),
      qual: qualityOf(egg), quan: Number(egg.amount) & 0xff, local: (Number(egg.status) & 0x20) !== 0,
      embryos: objects.active
        .filter((obj: WorldObject) => String(obj.holder_key || "") === String(egg.object_key))
        .sort((a: WorldObject, b: WorldObject) => (Number(a.legacy_order) | 0) - (Number(b.legacy_order) | 0))
        .map((obj: WorldObject) => ({
          type: Number(obj.type) & 0x3ff, qual: qualityOf(obj), quan: Number(obj.amount) & 0xff, mutant: (Number(obj.status) & 0x40) !== 0
        }))
    }));
  creatureEggsByState.set(objects, eggs);
  return eggs;
}

/** The characters whose players are connected, where they stand. */
function creaturePlayers(): Array<CreaturePlayerRuntime & { character: ServerCharacterRuntime }> {
  const nowMs = requestTimeMs();
  const live = state.presence.filter((row) => nowMs - row.updated_at_ms <= PRESENCE_TTL_MS);
  return state.characters
    .filter((c) => live.some((row) => row.user_id === String(c.user_id) && row.character_name === c.name))
    .map((c) => ({ key: String(c.character_id), ...(c.progress as AvatarProgressRuntime).position, character: c }));
}

/** The cells a character covers: its own, and its horse's rear when it rides. */
function characterCells(progress: AvatarProgressRuntime): Array<{ x: number; y: number }> {
  const at = progress.position;
  if (!progress.horse) return [{ x: at.x, y: at.y }];
  const rear = u6TwoPartRearRuntime(progress.horse.frame);
  return [{ x: at.x, y: at.y }, { x: at.x + rear.dx, y: at.y + rear.dy }];
}

/** Whether an actor stands on the cell: an NPC, a player character (or its horse's rear), or a creature other than `self`. */
function actorOccupies(x: number, y: number, z: number, self: ServerCreatureRuntime | null = null, moverType: number | null = null): boolean {
  if ((state.npcStates || []).some((npc) => npc.x === x && npc.y === y && npc.z === z)) return true;
  for (const p of creaturePlayers()) {
    if (p.z !== z) continue;
    if (characterCells(p.character.progress as AvatarProgressRuntime).some((cell) => cell.x === x && cell.y === y)) return true;
  }
  return creatures.creatures.some((c) => c !== self && c.z === z && creatureBlockingCellsRuntime(c).some((cell) => cell.x === x && cell.y === y)
    && (moverType === null || u6ActorBlocksStepRuntime(moverType, c.type)));
}

/** The creature with a cell at (x, y, z), or null. */
function creatureAt(x: number, y: number, z: number): ServerCreatureRuntime | null {
  return creatures.creatures.find((c) => c.z === z && creatureCellsRuntime(c).some((cell) => cell.x === x && cell.y === y)) ?? null;
}

/** Whether the rear of a horse another character rides is on the cell. */
function riderRearAt(x: number, y: number, z: number, self: ServerCharacterRuntime): boolean {
  return creaturePlayers().some((p) => p.character !== self && p.z === z && characterCells(p.character.progress as AvatarProgressRuntime)
    .slice(1).some((cell) => cell.x === x && cell.y === y));
}

/**
 * C_1E0F_000F for a creature of a type and frame: the ground and objects let
 * it by its way of moving, and no actor in its way stands there. `moving` is
 * D_17B4, set as it steps of itself, when TERRAIN_FLAG_08 refuses it.
 */
function creatureCanStand(
  creature: Pick<ServerCreatureRuntime, "type" | "frame">, x: number, y: number, z: number, self: ServerCreatureRuntime | null, moving = false
): boolean {
  const objects = state.worldObjects;
  if (!objects || !state.mapRuntime) return !actorOccupies(x, y, z, self, creature.type);
  const terrain = (tile: number) => objects.terrainType?.[tile & 0x7ff] ?? 0;
  const tileFlags1 = (tile: number) => objects.tileFlags?.[tile & 0x7ff] ?? 0;
  const ownTile = ((worldBaseTiles()[creature.type & 0x3ff] ?? 0) + creature.frame) & 0x7ff;
  return u6CreatureCanStepRuntime({
    type: creature.type,
    big2x2: (tileFlags1(ownTile) & 0xc0) === 0xc0,
    ground: terrain(state.mapRuntime.tileAt(x, y, z)),
    objects: [...serpentPiecesOn(x, y, z), ...objectTilesOverCell(state, x, y, z)],
    terrain, tileFlags1,
    tileFlags2: (tile) => objects.tileFlags2?.[tile & 0x7ff] ?? 0,
    // VarInt['Q' - 0x37] is not kept: the barrier stops creatures.
    sacredQuest: false,
    moving
  }) && !actorOccupies(x, y, z, self, creature.type);
}

/** C_1E0F_05D8: the cell is impassable, by its ground or an object on it (a serpent's piece among them). */
function cellImpassable(x: number, y: number, z: number): boolean {
  const terrainOf = (tile: number) => state.worldObjects.terrainType?.[tile & 0x7ff] ?? 0;
  return (terrainOf(state.mapRuntime?.tileAt(x, y, z) ?? 0) & 2) !== 0
    || serpentPiecesOn(x, y, z).some((piece) => (terrainOf(piece.tile) & 2) !== 0)
    || findLocObjects(x, y, z).some((obj: WorldObject) => (terrainOf(Number(obj.tile_id)) & 2) !== 0);
}

/** The pieces of the serpents' bodies on a cell, as the map objects they are in the original (OBJ_19D, qual their place in the chain). */
function serpentPiecesOn(x: number, y: number, z: number): U6StepObjectRuntime[] {
  const out: U6StepObjectRuntime[] = [];
  for (const c of creatures.creatures) {
    if (c.z !== z || !c.body) continue;
    c.body.forEach((piece, i) => {
      if (piece.x === x && piece.y === y) {
        out.push({ type: c.type, frame: piece.frame, tile: ((worldBaseTiles()[c.type] ?? 0) + piece.frame) & 0x7ff, anchored: true, qual: i + 1 });
      }
    });
  }
  return out;
}

/** The objects eggs put on the map: temporary (LOCAL), keyed by their egg. */
const EGG_OBJECT_KEY_PREFIX = "egg:";
const OBJ_STATUS_OK = 0x01;
const OBJ_STATUS_LOCAL = 0x20;
let eggObjectSeq = 0;

/** The fields spells and blows lay (`layFields`, `layOilFire`); the LOCAL ones are cleared with the eggs' objects. */
const FIELD_OBJECT_KEY_PREFIX = "field:";

function isEggObjectOnMap(obj: WorldObject): boolean {
  const key = String(obj.object_key || "");
  return (key.startsWith(EGG_OBJECT_KEY_PREFIX) || key.startsWith(FIELD_OBJECT_KEY_PREFIX)) && (Number(obj.status) & OBJ_STATUS_LOCAL) !== 0
    && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && (obj.holder_kind || "none") === "none";
}

/** C_1184_19AA: the temporary (LOCAL) objects eggs and blows left on the map are deleted where `keep` is false. */
function clearEggObjects(keep: (x: number, y: number, z: number) => boolean): void {
  const gone = state.worldObjects.active.filter((obj: WorldObject) => isEggObjectOnMap(obj) && !keep(Number(obj.x), Number(obj.y), Number(obj.z)));
  for (const obj of gone) {
    deleteWorldObjectRuntime(state, obj);
    vinePieceGrowers.delete(String(obj.object_key));
  }
  if (gone.length) refreshWorldObjectIndexes(state);
}

/**
 * The pieces tangle vines left (OBJ_16E, LOCAL, cleared with the eggs'
 * objects), each with the growing end that left it: the original's qual.
 */
const vinePieceGrowers = new Map<string, number>();

/** The tangle vine's piece that is the first object on a cell, with the end that left it while it is about, or null. */
/**
 * C_2337_08F1 among a cell's objects, once no live actor is there: the first
 * that COMBAT_canSee (its tile not IsTileIg, TileFlag2 0x10), else the first
 * of all. A tangle vine's piece carries the end that left it.
 */
function struckObjectAt(x: number, y: number, z: number): U6ObjectTargetRuntime | null {
  const objects = findLocObjects(x, y, z);
  const flags2 = state.worldObjects.tileFlags2;
  const seen = (tile: number) => ((flags2?.[tile & 0x7ff] ?? 0) & 0x10) === 0;
  // The dead's remains and blood (C_1184_1B3A's AddMapObj) head the cell, the
  // newest first. Their quantity is 0 (QualQuan(objNum, 0)), so LooseHP leaves them be.
  const remains = creatures.remains.filter((r) => r.x === x && r.y === y && r.z === z).reverse();
  const remainsTile = (r: CreatureRemainsRuntime) => (worldBaseTiles()[r.type & 0x3ff] ?? 0) + r.frame;
  const dead = remains.find((r) => seen(remainsTile(r)));
  const obj = dead ? null : objects.find((o: WorldObject) => seen(Number(o.tile_id)));
  const body = dead ?? (obj ? null : remains[0]);
  if (body) {
    const type = body.type & 0x3ff;
    return { kind: "object", key: `remains:${body.id}`, type, frame: body.frame, amount: 0, quanType: u6QuanTypeRuntime(type), grower: null };
  }
  const first = obj ?? objects[0];
  return first ? worldObjectTarget(first) : null;
}

/** A world object as a blow's target. */
function worldObjectTarget(obj: WorldObject): U6ObjectTargetRuntime {
  const type = Number(obj.type) & 0x3ff;
  const id = type === U6_OBJ_TANGLE_VINE ? vinePieceGrowers.get(String(obj.object_key)) : undefined;
  return {
    kind: "object", key: String(obj.object_key), type, frame: Number(obj.frame) & 0x3f, amount: Number(obj.amount) & 0xffff,
    quanType: u6QuanTypeRuntime(type), grower: id === undefined ? null : creatures.creatures.find((c) => c.id === id) ?? null
  };
}

/** The object a key names, as it is now. */
function objectByKey(key: string): WorldObject | null {
  return state.worldObjects.active.find((o: WorldObject) => String(o.object_key) === key) ?? null;
}

/**
 * Where an Attack's text shows a trap's explosion: a bomb or gas explodes
 * after its heading ("Bomb!", "Gas!"), before what it did. The attacker's
 * client draws it from here; the others see it on the clock.
 */
function explosionOfTrap(trap: ReturnType<typeof springWorldTrap> | null, text: string) {
  if (!trap?.at) return null;
  const heading = `${worldTrapLinesRuntime({ kind: trap.kind, hits: [] })[0]}\n`;
  const after = text.lastIndexOf(heading);
  return {
    at: trap.at, tile: trap.kind === "bomb" ? U6_TILE_BOMB_EXPLOSION : U6_TILE_GAS_EXPLOSION,
    text_at: after < 0 ? text.length : after + heading.length
  };
}

/** Whether someone the port does not strike yet is on the cell: another player or a person (NPC). */
function unstruckActorAt(x: number, y: number, z: number, self: ServerCharacterRuntime): boolean {
  const here = (p: { x?: unknown; y?: unknown; z?: unknown } | null | undefined) => !!p && Number(p.x) === x && Number(p.y) === y && Number(p.z) === z;
  return state.characters.some((c) => c !== self && characterIsPresent(c) && here((c.progress as AvatarProgressRuntime).position))
    || (state.npcStates || []).some(here);
}

/** An empty cell Attack names: its map tile's GetTileString, or null ("nothing!") for the void, TIL_0FF and TIL_1BC (D_B6DF). */
function emptyCellTarget(x: number, y: number, z: number): U6EmptyCellTargetRuntime {
  const tile = (state.mapRuntime?.tileAt(x, y, z) ?? 0) & 0x7ff;
  return { kind: "cell", name: tile === 0x0ff || tile === 0x1bc ? null : legacyLookupTileStringRuntime(tile, lookEntries()) };
}

/**
 * LooseHP's end of an object a blow broke: a mirror turns to its broken
 * frame; anything else is deleted (DeleteObj), what it held falling onto its
 * cell. Returns whether it was a mirror (the sound of glass).
 */
function breakWorldObject(obj: WorldObject, frame: number | null): boolean {
  if (frame !== null) {
    persistObjectFrameRuntime(state, obj, frame);
    return true;
  }
  const at = { x: Number(obj.x) | 0, y: Number(obj.y) | 0, z: Number(obj.z) | 0 };
  for (const content of containedObjectsInFindInvOrderRuntime(state, obj)) moveObjectToMapRuntime(state, content, at);
  deleteWorldObjectRuntime(state, obj);
  return false;
}

/** AddMapObj(OBJ_16E, LOCAL, QualQuan(vine, 0), x, y, MapZ), with the frame __TryGrowVine gives it. */
function layVinePiece(vine: ServerCreatureRuntime, x: number, y: number, frame: number): void {
  eggObjectSeq += 1;
  const key = `${EGG_OBJECT_KEY_PREFIX}vine:${vine.egg_key}:${Date.now().toString(36)}:${eggObjectSeq}`;
  spawnMapObjectRuntime(state, {
    type: U6_OBJ_TANGLE_VINE, frame, x, y, z: vine.z, amount: 0, status: OBJ_STATUS_LOCAL, objectKey: key, baseTiles: worldBaseTiles()
  });
  vinePieceGrowers.set(key, vine.id);
  refreshWorldObjectIndexes(state);
}

// A restarted server has every egg unhatched, so what eggs left on the map is gone too.
let eggObjectsPurged = false;

/** Hatches the eggs coming into the players' areas and clears what is left outside them all. */
/** Where the slimes were when their frames were last drawn together. */
let slimeLayout = "";

/**
 * C_1184_0BC1 once the slimes have been added, moved or deleted. Run as a
 * round, a hatching or a blow ends, it may also join a slime's neighbours
 * as it falls asleep (its shape no longer a slime's), which the original
 * leaves for the next slime that moves.
 */
function settleSlimes(): void {
  const layout = creatures.creatures.filter((c) => c.type === U6_OBJ_SLIME).map((c) => `${c.id}:${c.x},${c.y},${c.z}`).join(";");
  if (layout === slimeLayout) return;
  slimeLayout = layout;
  u6SlimeFramesRuntime(creatures.creatures);
}

function refreshCreatures(): boolean {
  const changed = hatchAndClearCreatures();
  settleSlimes();
  return changed;
}

function hatchAndClearCreatures(): boolean {
  if (!eggObjectsPurged && state.worldObjects) {
    eggObjectsPurged = true;
    clearEggObjects(() => false);
  }
  return refreshCreatureAreasRuntime(creatures, creatureHatchDeps());
}

/** What hatching needs of the world: the players, the eggs, the clock, the ground. */
function creatureHatchDeps(): CreatureHatchDepsRuntime {
  return {
    players: creaturePlayers(),
    eggsIn: (x, y, z) => creatureEggs().filter((egg) => egg.z === z
      && ((egg.x - x) & (z ? 0xff : 0x3ff)) < U6_AREA_SIZE && ((egg.y - y) & (z ? 0xff : 0x3ff)) < U6_AREA_SIZE),
    hour: state.worldClock.time_h,
    rand: osiRand,
    // The creatures ported so far, and objects: an egg with any other creature in it waits, unhatched.
    ported: u6CreatureEggPortedRuntime,
    canStand: (type, x, y, z) => creatureCanStand({ type, frame: u6IsTwoPartAnimalRuntime(type) ? U6_TWO_PART_BORN_FRAME : 0 }, x, y, z, null),
    submissive: (player) => heldObjectsOf(player.key).some((obj) => (Number(obj.type) & 0x3ff) === U6_OBJ_AMULET_OF_SUBMISSION),
    place: (objects) => {
      for (const obj of objects) {
        eggObjectSeq += 1;
        spawnMapObjectRuntime(state, {
          type: obj.type, frame: 0, x: obj.x, y: obj.y, z: obj.z, amount: obj.amount, status: OBJ_STATUS_OK | OBJ_STATUS_LOCAL,
          objectKey: `${EGG_OBJECT_KEY_PREFIX}${obj.egg_key}:${Date.now().toString(36)}:${eggObjectSeq}`, baseTiles: worldBaseTiles()
        });
      }
      refreshWorldObjectIndexes(state);
    },
    clearOutside: clearEggObjects
  };
}

/** A round of creature turns, as a game minute passes. Its rolls come from the clock's stream. */
function runCreatureRound(): void {
  const players = creaturePlayers();
  // C_1E0F_4746 draws the battle lines once, before the turns: here once a round for each player's area.
  const formations = new Map<string, U6FormationRuntime<ServerCreatureRuntime>>();
  /** CyclopsFlag: where the ground last shook this round, and for how long. */
  const cyclops: { quake: { at: { x: number; y: number; z: number }; duration: number } | null } = { quake: null };
  const world: U6CreatureWorldRuntime = {
    rand: clockOsiRand,
    canStep: (actor, x, y) => creatureCanStand(actor, x, y, actor.z, actor as ServerCreatureRuntime, true),
    terrainPoints: (actor) => u6TerrainStepPointsRuntime(
      state.mapRuntime?.tileAt(actor.x, actor.y, actor.z) ?? 0,
      findLocObjects(actor.x, actor.y, actor.z).map((obj: WorldObject) => Number(obj.tile_id)),
      (tile) => state.worldObjects.terrainType?.[tile & 0x7ff] ?? 0),
    sideBlocked: cellImpassable,
    player: (actor) => nearestPlayerRuntime(players, actor) ?? actor,
    party: (actor) => players.filter((p) => p.z === actor.z),
    doorway: (actor, x, y, closing) => {
      if (u6MonsterFlagsRuntime(actor.type) & U6_MONSTER_FLAG.HUMAN) setNpcDoorAt(state, { x, y, z: actor.z }, closing);
    },
    // COMBAT_pickOpponent goes through the party, then the other actors, those alive it can see (COMBAT_canSee).
    seen: (actor) => creatureSeen(actor as ServerCreatureRuntime, players),
    pickWeapon: (actor, opponent) => {
      const creature = actor as ServerCreatureRuntime;
      const range = opponent ? u6CombatRangeRuntime(opponent.x, opponent.y, actor.x, actor.y) : 9;
      const index = u6PickWeaponRuntime(creature.possessions, range, false, clockOsiRand);
      const type = index < 0 ? actor.type & 0x3ff : creature.possessions[index].type;
      const ammunition = u6AmmunitionForRuntime(type);
      return { index, type, range: u6WeaponRangeRuntime(type), loaded: ammunition === null || creature.possessions.some((item) => item.type === ammunition) };
    },
    missileReaches: (actor, x, y, range) => u6MissileFlightRuntime({
      from: { x: actor.x, y: actor.y }, to: [{ x, y }], maxRange: range, tile: 0, attr: 0,
      enters: (tx, ty, adjacent) => missileEnters(tx, ty, actor.z, adjacent)
    }).reached,
    strike: (actor, opponent, weapon) => creatureStrike(actor as ServerCreatureRuntime, opponent, weapon, players),
    quake: (actor, duration) => { cyclops.quake = { at: { x: actor.x, y: actor.y, z: actor.z }, duration }; },
    seatFacing: (x, y, z) => {
      for (const obj of findLocObjects(x, y, z)) {
        const type = Number(obj.type) & 0x3ff;
        if (type === U6_OBJ_CHAIR) return Number(obj.frame) | 0;
        if (type === U6_OBJ_SEAT_147 && (Number(obj.frame) | 0) === 2) return 2;
      }
      return null;
    },
    arrestee: (actor) => {
      const offender = players.find((p) => p.key === (actor as ServerCreatureRuntime).arrest_of);
      if (!offender || offender.z !== actor.z) return null;
      const stats = (offender.character.progress as AvatarProgressRuntime).stats;
      return { x: offender.x, y: offender.y, seen: !u6IsDeadRuntime(stats) && !stats.invisible && !stats.dragged_under };
    },
    caught: (actor) => guardCaught(actor as ServerCreatureRuntime),
    underground: (actor) => creatureUnderground(actor as ServerCreatureRuntime),
    formation: (actor) => {
      const player = nearestPlayerRuntime(players, actor);
      const key = player ? player.key : "";
      let lines = formations.get(key);
      if (!lines) {
        lines = player
          ? creatureFormationRuntime(creatures, players, player, playerFacing(player as CreatureRoundPlayer))
          : creatureFormationRuntime(creatures, [], { key: "", x: actor.x, y: actor.y, z: actor.z }, { dx: 0, dy: 0 });
        formations.set(key, lines);
      }
      return lines;
    },
    actorAt: (x, y, z) => players.some((p) => p.z === z && p.x === x && p.y === y && !u6IsDeadRuntime((p.character.progress as AvatarProgressRuntime).stats))
      || (state.npcStates || []).some((npc) => npc.z === z && npc.x === x && npc.y === y)
      || creatures.creatures.some((c) => c.z === z && c.x === x && c.y === y),
    vine: (actor, x, y, frame) => {
      layVinePiece(actor as ServerCreatureRuntime, x, y, frame);
      return true;
    }
  };
  for (const p of players) playerUnderground(p);
  runCreatureRoundRuntime(creatures, players, world);
  settleSlimes();
  // OtherAnimations: the last cyclops to step shakes the ground (one CyclopsFlag for the whole round).
  if (cyclops.quake) noteWorldEffect({ kind: "quake", ...cyclops.quake }, null);
}

type CreatureRoundPlayer = ReturnType<typeof creaturePlayers>[number];

/** Console text, '`' marking a capital, to the characters who see the place. */
function tellSeeing(place: CellRuntime, text: string): void {
  const lines = u6ConsoleLinesRuntime(text);
  if (!lines.length) return;
  for (const c of charactersSeeing(place)) {
    for (const line of lines) pushAvatarConsoleLineRuntime(c.progress as AvatarProgressRuntime, line);
  }
}

/**
 * C_1E0F_0FA9 for a creature a corpser holds, at its turn: it is
 * regurgitated if OSI_rand(1, 30) falls under its strength, and then acts;
 * else it loses OSI_rand(1, 15) hit points and its turn.
 */
function creatureUnderground(c: ServerCreatureRuntime): boolean {
  const turn = u6DraggedUnderTurnRuntime(u6CreatureStrRuntime(c), clockOsiRand);
  const place = { x: c.x, y: c.y, z: c.z };
  if (turn.regurgitated) {
    delete c.draggedUnder;
    tellSeeing(place, `\`${objectLookName(c.type, c.frame)} regurgitated!\n`);
    return false;
  }
  const { text } = u6LooseHpCreatureRuntime(creatures, c, turn.damage, clockOsiRand, (cc, x, y) => creatureCanStand(cc, x, y, cc.z, null));
  tellSeeing(place, text);
  return true;
}

/**
 * C_1E0F_0FA9 for a player character a corpser holds: "ARGH!" (D_356A_0181),
 * then the same roll. Multiplayer: a player has no turn in the creature
 * round, so the roll comes once a round, before the creatures act.
 */
function playerUnderground(p: CreatureRoundPlayer): void {
  const progress = p.character.progress as AvatarProgressRuntime;
  const { stats } = progress;
  if (!stats.dragged_under || u6IsDeadRuntime(stats)) return;
  const name = String(p.character.name || "");
  pushAvatarConsoleLineRuntime(progress, `${name}:`);
  pushAvatarConsoleLineRuntime(progress, "ARGH!");
  const turn = u6DraggedUnderTurnRuntime(u6GetStrRuntime(stats), clockOsiRand);
  if (turn.regurgitated) {
    delete stats.dragged_under;
    tellSeeing({ x: p.x, y: p.y, z: p.z }, `\`${name} regurgitated!\n`);
    return;
  }
  u6LooseHpRuntime(stats, turn.damage);
}

/** The way a player faces (GetDirection of Party[0]), from their presence. */
function playerFacing(p: CreatureRoundPlayer): { dx: number; dy: number } {
  const row = state.presence.find((r) => r.user_id === String(p.character.user_id) && r.character_name === p.character.name);
  return { dx: Math.sign(Number(row?.facing_dx) || 0), dy: Math.sign(Number(row?.facing_dy) || 0) };
}

/** Whether a player character is alive and seen (COMBAT_canSee: not invisible). */
function playerSeen(p: CreatureRoundPlayer): boolean {
  const stats = (p.character.progress as AvatarProgressRuntime).stats;
  return !u6IsDeadRuntime(stats) && !stats.invisible && !stats.dragged_under;
}

/**
 * The actors a creature sees, for COMBAT_pickOpponent. Multiplayer: one that
 * holds a grudge (`foe_of`) fights only that player among the players. People
 * (NPCs) are seen, but not fought until their combat is ported.
 */
function creatureSeen(actor: ServerCreatureRuntime, players: readonly CreatureRoundPlayer[]): U6SeenActorRuntime[] {
  return [
    ...players.filter((p) => p.z === actor.z && playerSeen(p)).map((p) => ({
      key: p.key, x: p.x, y: p.y, mode: U6_AI.COMMAND, alignment: U6_ALIGNMENT.GOOD, fightable: !actor.foe_of || actor.foe_of === p.key,
      might: playerMight(p)
    })),
    ...(state.npcStates || []).filter((npc) => npc.z === actor.z).map((npc, i) => ({
      key: `npc:${i}`, x: npc.x, y: npc.y, mode: U6_AI.MOTIONLESS, alignment: U6_ALIGNMENT.NEUTRAL, fightable: false, might: 0
    })),
    ...creatures.creatures.filter((c) => c !== actor && c.z === actor.z && !c.invisible && !c.draggedUnder && !(c.type === 0x165 && c.frame === 0)).map((c) => ({
      key: `creature:${c.id}`, x: c.x, y: c.y, mode: c.mode, alignment: c.alignment, fightable: true, might: c.str + c.dex + c.int
    }))
  ];
}

/** STREN + DEXTE + INTEL of a player character, as COMBAT_AI_Bersek weighs it. */
function playerMight(p: CreatureRoundPlayer): number {
  const { stats } = p.character.progress as AvatarProgressRuntime;
  return stats.str + stats.dex + stats.int;
}

/** A player character as a creature's blow strikes it. */
function playerFoe(p: CreatureRoundPlayer): CreatureFoePlayerRuntime {
  const progress = p.character.progress as AvatarProgressRuntime;
  const { stats } = progress;
  return {
    kind: "player", key: p.key, name: String(p.character.name || ""), x: p.x, y: p.y, stats,
    combatant: { type: progress.horse ? U6_OBJ_HORSE_WITH_RIDER : U6_OBJ_AVATAR, str: u6GetStrRuntime(stats), dex: u6GetDexRuntime(stats) },
    armour: u6ProtectionRuntime(readiedObjectsOf(p.key).map((obj) => Number(obj.type) & 0x3ff), stats.cursed, (stats.npc_status & U6_NPC_STATUS.PROTECTED) !== 0),
    inventory: heldObjectsOf(p.key).map((obj) => ({ key: String(obj.object_key), type: Number(obj.type) & 0x3ff, frame: Number(obj.frame) | 0 }))
  };
}

/** C_2337_0A4E: the one that struck the creature from close by since its last action still stands within one, awake and able. */
function creatureInterfered(actor: ServerCreatureRuntime, players: readonly CreatureRoundPlayer[]): boolean {
  if (!actor.leader || !(actor.mode > U6_AI.FOLLOW && actor.mode < U6_AI.AI_10)) return false;
  const near = (at: { x: number; y: number; z: number }) => at.z === actor.z && Math.abs(at.x - actor.x) < 2 && Math.abs(at.y - actor.y) < 2;
  const player = players.find((p) => p.key === actor.leader);
  if (player) {
    const stats = (player.character.progress as AvatarProgressRuntime).stats;
    return u6ActorTakesTurnRuntime(stats) && near(player);
  }
  const creature = creatures.creatures.find((c) => `creature:${c.id}` === actor.leader);
  return !!creature && !u6CreatureIdleRuntime(creature) && near(creature);
}

/**
 * The rest of a creature's __TryHit (`creature_combat_runtime.ts`): what it
 * prints goes to the characters who see the attacker, and its missile is
 * drawn for them.
 */
function creatureStrike(actor: ServerCreatureRuntime, opponent: U6SeenActorRuntime, weapon: U6CreatureWeaponRuntime, players: readonly CreatureRoundPlayer[]): void {
  const player = players.find((p) => p.key === opponent.key);
  const creature = player ? null : creatures.creatures.find((c) => `creature:${c.id}` === opponent.key);
  if (!player && !creature) return;
  const target: CreatureFoeRuntime = player ? playerFoe(player) : { kind: "creature", creature: creature as ServerCreatureRuntime };
  const z = actor.z;
  const item = weapon.index < 0 ? null : actor.possessions[weapon.index];
  const blow = u6CreatureBlowRuntime(creatures, {
    attacker: actor, weapon, target, interfered: creatureInterfered(actor, players), rand: clockOsiRand,
    nameOf: objectLookName,
    centre: nearestPlayerRuntime(players, actor) ?? actor,
    canStand: (c, x, y) => creatureCanStand(c, x, y, c.z, c),
    missile: {
      tile: item ? u6MissileTileRuntime(item.type, ((worldBaseTiles()[item.type] ?? 0) + item.frame) & 0x7ff, (t) => worldBaseTiles()[t] ?? 0) : 0,
      enters: (x, y, adjacent) => missileEnters(x, y, z, adjacent),
      at: (x, y) => creatureMissileCellAt(actor, x, y, players),
      trapped: (struck) => { const obj = objectByKey(struck.key); return !!obj && containerHasTrapRuntime(state, obj); },
      sweep: (x, y, adjacent) => creatureSweepCell(x, y, z, adjacent, players),
      actorsOn: (x, y) => creatureActorsOn(x, y, z, players),
      actors: () => creatureChainActors(z, players)
    }
  });
  if (!blow) return;
  if (blow.missile) {
    noteWorldEffect({ kind: "missile", missile: { ...blow.missile, from: { ...blow.missile.from, z }, to: { ...blow.missile.to, z } } }, null);
  }
  if (blow.wind) {
    noteWorldEffect({ kind: "wind", from: { ...blow.wind.from, z }, to: { ...blow.wind.to, z }, tile: blow.wind.tile }, null);
  }
  if (blow.thrown?.to && !missileLostAt(blow.thrown.to.x, blow.thrown.to.y, z)) {
    // C_2337_0B99's MoveObj and SetOwned: what a creature carries is temporary (AddInvObj's LOCAL), so it goes as its egg's objects go.
    eggObjectSeq += 1;
    spawnMapObjectRuntime(state, {
      type: blow.thrown.type, frame: blow.thrown.frame, x: blow.thrown.to.x, y: blow.thrown.to.y, z, amount: 0,
      status: OBJ_STATUS_OK | OBJ_STATUS_LOCAL | U6_OBJ_STATUS_OWNED,
      objectKey: `${EGG_OBJECT_KEY_PREFIX}${actor.egg_key}:${Date.now().toString(36)}:${eggObjectSeq}`, baseTiles: worldBaseTiles()
    });
    refreshWorldObjectIndexes(state);
  }
  for (const leap of blow.chain ?? []) {
    noteWorldEffect({ kind: "missile", missile: { ...leap, from: { ...leap.from, z }, to: { ...leap.to, z } } }, null);
  }
  if (blow.web) noteWorldEffect({ kind: "web", from: { ...blow.web.from, z }, to: { ...blow.web.to, z }, tile: U6_TILE_WEB }, null);
  if (blow.explosion) {
    const place = { x: blow.explosion.x, y: blow.explosion.y, z };
    noteWorldEffect({ kind: "explosion", at: place, tile: blow.explosion.tile }, null);
    afterExplosion(place);
  }
  if (blow.fields) layFields(blow.fields, z);
  for (const { key, loss } of blow.objects ?? []) {
    // LooseHP on the object the missile came down on; a mirror's karma is no player's.
    const obj = objectByKey(key);
    if (!obj) continue;
    if (loss.kind === "damaged") persistObjectAmountRuntime(state, obj, loss.amount);
    else breakWorldObject(obj, loss.frame);
    refreshWorldObjectIndexes(state);
  }
  if (blow.lost) {
    // DeleteObj: what a slug dissolved or a gremlin stole.
    for (const key of blow.lost) {
      const obj = state.worldObjects.active.find((o) => String(o.object_key) === key);
      if (obj) deleteWorldObjectRuntime(state, obj);
    }
    refreshWorldObjectIndexes(state);
  }
  tellSeeing({ x: actor.x, y: actor.y, z }, blow.text);
}

/** C_2337_08F1 for a creature's missile: what it strikes on the cell. */
function creatureMissileCellAt(actor: ServerCreatureRuntime, x: number, y: number, players: readonly CreatureRoundPlayer[]): CreatureMissileCellRuntime {
  if (creatureCellsRuntime(actor).some((cell) => cell.x === x && cell.y === y)) return { kind: "self" };
  const creature = creatureAt(x, y, actor.z);
  if (creature) return { kind: "creature", creature };
  const player = players.find((p) => p.z === actor.z && characterCells(p.character.progress as AvatarProgressRuntime).some((cell) => cell.x === x && cell.y === y));
  if (player) return playerSeen(player) ? playerFoe(player) : { kind: "none" };
  const here = (p: { x?: unknown; y?: unknown; z?: unknown } | null | undefined) => !!p && Number(p.x) === x && Number(p.y) === y && Number(p.z) === actor.z;
  if ((state.npcStates || []).some(here)) return { kind: "unported" };
  return struckObjectAt(x, y, actor.z) ?? { kind: "none" };
}

/**
 * Missiles' sweep of a cell for a creature's magic wind: the actors on it, in
 * the collision mask's actor order (player characters first, then
 * creatures by their number; people, whom this port does not strike yet,
 * stop the spell), unless its map tile stops missiles; and whether the
 * missile enters it. A hidden OBJ_165 is not swept.
 */
function creatureSweepCell(x: number, y: number, z: number, adjacent: boolean, players: readonly CreatureRoundPlayer[]): { actors: SweptActorRuntime[]; enters: boolean } {
  const flags = state.worldObjects.tileFlags?.[(state.mapRuntime?.tileAt(x, y, z) || 0) & 0x7ff] ?? 0;
  if (!((adjacent && (flags & 0x08) !== 0) || (flags & 0x20) === 0)) return { actors: [], enters: false };
  return { actors: creatureActorsOn(x, y, z, players), enters: missileEnters(x, y, z, adjacent) };
}

/**
 * The actors on a cell, as `creatureSweepCell` collects them, whatever its
 * tile: Explosion and MagicWind keep only actors (below 0x100), so a horse's
 * or two-part animal's rear and a dragon's parts are not struck.
 */
function creatureActorsOn(x: number, y: number, z: number, players: readonly CreatureRoundPlayer[]): SweptActorRuntime[] {
  return [
    ...players.filter((p) => p.z === z && p.x === x && p.y === y && !u6IsDeadRuntime((p.character.progress as AvatarProgressRuntime).stats))
      .map((p) => ({ order: state.characters.indexOf(p.character), foe: playerFoe(p) })),
    ...creatures.creatures.filter((c) => c.z === z && c.x === x && c.y === y && !(c.type === 0x165 && c.frame === 0))
      .map((c) => ({ order: 0x10000 + c.id, foe: { kind: "creature" as const, creature: c } })),
    ...(state.npcStates || []).filter((npc) => npc.z === z && npc.x === x && npc.y === y).map(() => ({ order: -1, foe: null }))
  ];
}

/**
 * The living actors on a level, in the order `creatureActorsOn` gives them,
 * for C_1944_0F02: the players, the creatures (a closed corpser is not
 * seen), then the people, whom this port does not strike yet.
 */
function creatureChainActors(z: number, players: readonly CreatureRoundPlayer[]): ChainActorRuntime[] {
  return [
    ...players.filter((p) => p.z === z && !u6IsDeadRuntime((p.character.progress as AvatarProgressRuntime).stats)
      && !(p.character.progress as AvatarProgressRuntime).stats.dragged_under).map((p) => ({
      order: state.characters.indexOf(p.character), x: p.x, y: p.y,
      invisible: !!(p.character.progress as AvatarProgressRuntime).stats.invisible, player: true, foe: playerFoe(p) as CreatureFoeRuntime
    })),
    ...creatures.creatures.filter((c) => c.z === z && !c.draggedUnder && !(c.type === 0x165 && c.frame === 0)).map((c) => ({
      order: 0x10000 + c.id, x: c.x, y: c.y, invisible: !!c.invisible, player: false, foe: { kind: "creature" as const, creature: c }
    })),
    ...(state.npcStates || []).filter((npc) => npc.z === z).map((npc) => ({
      order: -1, x: npc.x, y: npc.y, invisible: false, player: false, foe: null
    }))
  ];
}

let fieldObjectSeq = 0;

/**
 * C_2337_0B99's flask of oil: a fire field AddMapObj'd (LOCAL) where it came
 * down, unless the map tile there is TERRAIN_FLAG_01; it asks nothing of
 * what stands there. Whether one was laid.
 */
function layOilFire(x: number, y: number, z: number): boolean {
  if (!state.worldObjects) return false;
  const tile = (state.mapRuntime?.tileAt(x, y, z) ?? 0) & 0x7ff;
  if ((state.worldObjects.terrainType?.[tile] ?? 0) & 0x01) return false;
  fieldObjectSeq += 1;
  spawnMapObjectRuntime(state, {
    type: U6_OBJ_FIRE_FIELD, frame: 0, x, y, z, amount: 0, status: OBJ_STATUS_LOCAL,
    objectKey: `${FIELD_OBJECT_KEY_PREFIX}${Date.now().toString(36)}:${fieldObjectSeq}`, baseTiles: worldBaseTiles()
  });
  return true;
}

/**
 * A spell's fields (C_1944_27AF's fire field, C_1944_35EC's webs): each is
 * AddObj'd (status 0, so it stays) on its cell, deleted again unless
 * C_1E0F_000F lets it stand there. An actor on the cell, but for the small
 * ones, refuses it.
 */
function layFields(fields: readonly { type: number; x: number; y: number }[], z: number): void {
  if (!state.worldObjects) return;
  let laid = false;
  for (const { type, x, y } of fields) {
    if (!creatureCanStand({ type, frame: 0 }, x, y, z, null)) continue;
    fieldObjectSeq += 1;
    spawnMapObjectRuntime(state, {
      type, frame: 0, x, y, z, amount: 1, status: 0,
      objectKey: `${FIELD_OBJECT_KEY_PREFIX}${Date.now().toString(36)}:${fieldObjectSeq}`, baseTiles: worldBaseTiles()
    });
    laid = true;
  }
  if (laid) refreshWorldObjectIndexes(state);
}

/** Offenders a guard has caught, waiting on their answer (C_1E0F_3B60's CON_getch): the guard's id, by character id. */
const pendingArrests = new Map<string, number>();

/** Missiles' test of a cell: a map tile that stops missiles (a window only next to the source), or an object's tile that does. */
function missileEnters(x: number, y: number, z: number, adjacent: boolean): boolean {
  const tileFlags = state.worldObjects.tileFlags;
  const flags = tileFlags?.[(state.mapRuntime?.tileAt(x, y, z) || 0) & 0x7ff] ?? 0;
  return ((adjacent && (flags & 0x08) !== 0) || (flags & 0x20) === 0)
    && !findLocObjects(x, y, z).some((obj: WorldObject) => ((tileFlags?.[Number(obj.tile_id) & 0x7ff] ?? 0) & 0x20) !== 0);
}

/**
 * C_2337_08F1 for a player's missile: what it strikes on the cell. A
 * creature, the attacker, an object (the dead's remains among them), or
 * nothing; another character or an NPC is not struck by this port yet.
 */
function missileCellAt(x: number, y: number, z: number, self: ServerCharacterRuntime): MissileCellRuntime {
  const creature = creatureAt(x, y, z);
  if (creature) return { kind: "creature", creature };
  if (characterCells(self.progress as AvatarProgressRuntime).some((cell) => cell.x === x && cell.y === y)) return { kind: "self" };
  if (unstruckActorAt(x, y, z, self)) return { kind: "unported" };
  return struckObjectAt(x, y, z) ?? { kind: "none" };
}

/** C_2337_0B99: a thrown weapon falling on water (TERRAIN_FLAG_01 and 02) or the void (TIL_0FC..0FF) with nothing there is lost. */
function missileLostAt(x: number, y: number, z: number): boolean {
  const tile = (state.mapRuntime?.tileAt(x, y, z) ?? 0) & 0x7ff;
  const terrain = state.worldObjects.terrainType?.[tile] ?? 0;
  return (((terrain & 0x01) !== 0 && (terrain & 0x02) !== 0) || (tile >= 0x0fc && tile <= 0x0ff)) && findLocObjects(x, y, z).length === 0;
}

/** C_2337_0B99's MoveObj and SetOwned: the thrown weapon lies where it fell, free to take. */
function dropThrownObject(obj: WorldObject, x: number, y: number, z: number): void {
  moveObjectToMapRuntime(state, obj, { x, y, z });
  obj.status = (Number(obj.status) | U6_OBJ_STATUS_OWNED) & 0xff;
  persistPatchedObject(state, obj);
}

/** C_2337_1B0E as the creatures hear it, about the character (`creature_runtime.ts`). */
function hueAndCry(character: ServerCharacterRuntime): void {
  u6HueAndCryRuntime(creatures, { key: String(character.character_id), ...(character.progress as AvatarProgressRuntime).position });
}

/**
 * C_1E0F_3B60: a guard stands beside the one it is after. Once the guard
 * would ask (TalkFlags[5] & 0x80), ArrestMsg goes to their console and the
 * question waits on their answer; before that the guard lets them be. One
 * already asked by another guard is asked once: this guard keeps after them.
 */
function guardCaught(guard: ServerCreatureRuntime): void {
  const id = String(guard.arrest_of || "");
  const offender = state.characters.find((c) => String(c.character_id) === id);
  if (!offender) return;
  const progress = offender.progress as AvatarProgressRuntime;
  if (!u6ArrestAsksRuntime(progress.talk_flags)) return;
  if (pendingArrests.has(id)) {
    guard.mode = U6_AI.ARREST;
    return;
  }
  pendingArrests.set(id, guard.id);
  for (const line of U6_ARREST_LINES) pushAvatarConsoleLineRuntime(progress, line);
}

/**
 * Coming quietly (`common/u6_arrest.ts`): the character wakes in the jail, its
 * lock picks gone and the jail key in the desk, the cell door locked.
 */
function goToJail(character: ServerCharacterRuntime): void {
  const progress = character.progress as AvatarProgressRuntime;
  const id = String(character.character_id);
  const held = state.worldObjects.active.filter((obj: WorldObject) => heldByCharacter(obj, id)).flatMap(objectAndContents);
  const jail = u6JailItemsRuntime(held.map((obj: WorldObject) => ({ obj, type: Number(obj.type), quality: qualityOf(obj) })));
  for (const { obj } of jail.remove) deleteWorldObjectRuntime(state, obj);
  const desk = findLocObjects(U6_JAIL_DESK_AT.x, U6_JAIL_DESK_AT.y, U6_JAIL_DESK_AT.z)
    .find((obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_JAIL_DESK);
  if (desk) for (const { obj } of jail.toDesk) moveObjectIntoContainerRuntime(state, obj, desk);
  const door = findLocObjects(U6_JAIL_DOOR_AT.x, U6_JAIL_DOOR_AT.y, U6_JAIL_DOOR_AT.z)
    .find((obj: WorldObject) => (Number(obj.type) & 0x3ff) === U6_OBJ_JAIL_DOOR);
  if (door && jail.lockDoor) persistObjectFrameRuntime(state, door, U6_JAIL_DOOR_LOCKED_FRAME);
  refreshWorldObjectIndexes(state);
  progress.position = { ...U6_JAIL_POSITION };
}

/**
 * Use on a horse (C_27A1_5503): the character mounts it, standing where its
 * head was, and the horse is gone from the map. Sherry's and BehLem's
 * refusals are theirs alone, so only "already on a horse" is left; one
 * aboard a vehicle is refused as for any mount (C_27A1_60F5).
 */
function useHorse(character: ServerCharacterRuntime, horse: ServerCreatureRuntime) {
  const progress = character.progress as AvatarProgressRuntime;
  const at = progress.position;
  const shown = { object_key: `creature:${horse.id}`, type: horse.type, frame: horse.frame, x: horse.x, y: horse.y, z: horse.z } as WorldObject;
  const result = { ...idleUseResult(shown), ok: false, message: WORLD_USE_MESSAGE.TEXT, message_text: "", object_revision: (stateCheckpoint?.seq || 0) + 1 };
  const inReach = horse.z === at.z && creatureCellsRuntime(horse).some((cell) => Math.abs(cell.x - at.x) <= 1 && Math.abs(cell.y - at.y) <= 1);
  if (!inReach) return { ...result, message: WORLD_USE_MESSAGE.OUT_OF_RANGE, message_text: "Out of range!" };
  if (progress.vehicle) return { ...result, message_text: U6_NOT_ABOARD_SHIP };
  if (progress.horse) return { ...result, message_text: "\nYou're already on a horse!\n" };
  creatures.creatures.splice(creatures.creatures.indexOf(horse), 1);
  progress.horse = { frame: horse.frame & 7 };
  progress.position = { x: horse.x, y: horse.y, z: horse.z };
  return { ...result, ok: true, changed: true, position: { ...progress.position }, horse: progress.horse };
}

/**
 * Use on a mounted character (C_27A1_55F0): the rider is on foot where the
 * head was, and a fresh horse (EGG_generate) is put in the first cell about
 * it a walker may stand on, by columns from the west; with none, "No room!"
 * and the horse is gone.
 */
function dismountHorse(character: ServerCharacterRuntime, at: CellRuntime = (character.progress as AvatarProgressRuntime).position): string {
  const progress = character.progress as AvatarProgressRuntime;
  const { x, y, z } = at;
  progress.horse = null;
  const stats = u6CreatureStatsRuntime(U6_OBJ_HORSE, osiRand);
  const horse: ServerCreatureRuntime = {
    id: creatures.nextId++, type: U6_OBJ_HORSE, frame: 6, x, y, z, mode: 0, comMode: 0, points: stats.dex, dex: stats.dex,
    alignment: stats.alignment, str: stats.str, int: stats.int, hp: stats.hp, level: stats.level, egg_key: "",
    direction: 0, walking: false, arrest_of: null, possessions: u6CreaturePossessionsRuntime(U6_OBJ_HORSE, osiRand)
  };
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      if (i === 1 && j === 1) continue;
      if (creatureCanStand(horse, x + i - 1, y + j - 1, z, null)) {
        horse.x = x + i - 1;
        horse.y = y + j - 1;
        creatures.creatures.push(horse);
        return "";
      }
    }
  }
  return "\nNo room!\n";
}

function useMountedSelf(character: ServerCharacterRuntime) {
  const progress = character.progress as AvatarProgressRuntime;
  const frame = (progress.horse as { frame: number }).frame;
  const shown = { object_key: U6_ABOARD_TARGET_KEY, type: U6_OBJ_HORSE_WITH_RIDER, frame, ...progress.position } as WorldObject;
  const text = dismountHorse(character);
  return {
    ...idleUseResult(shown), ok: true, message: WORLD_USE_MESSAGE.TEXT, message_text: text,
    changed: true, position: { ...progress.position }, horse: null, object_revision: (stateCheckpoint?.seq || 0) + 1
  };
}

/** A rider's step: the horse turns and its legs move (C_1E0F_0664); the rear follows from the frame. */
function rideStep(progress: AvatarProgressRuntime, dir: number): void {
  const horse = progress.horse as { frame: number };
  const at = progress.position;
  horse.frame = u6TwoPartStepRuntime({
    frame: horse.frame, rearFrame: u6TwoPartRearRuntime(horse.frame).frame, x: at.x, y: at.y, dir,
    sideBlocked: (x, y) => cellImpassable(x, y, at.z)
  }).frame & 7;
}

/** The tile others see a character as: its vehicle, or its horse's head. */
function riddenTile(progress: AvatarProgressRuntime): number {
  if (progress.vehicle) return Number(vehicleObjectView(progress.vehicle, progress.position).tile_id);
  if (progress.horse) return ((Number(worldBaseTiles()[U6_OBJ_HORSE_WITH_RIDER]) || 0) + progress.horse.frame) & 0xffff;
  return 0;
}

/** The creatures a client at `position` is sent: those on its level within a screen and more. */
function creaturesSeenFrom(position: { x: number; y: number; z: number } | undefined) {
  if (!position) return [];
  return creatures.creatures
    // The view (C_1184's pass over the objects) skips an invisible actor not under player control.
    .filter((c) => c.z === position.z && !c.invisible && !c.draggedUnder && Math.max(Math.abs(c.x - position.x), Math.abs(c.y - position.y)) <= 24)
    .map(creatureViewRuntime)
    .concat(creatures.remains
      .filter((r) => r.z === position.z && Math.max(Math.abs(r.x - position.x), Math.abs(r.y - position.y)) <= 24)
      .map(remainsViewRuntime));
}

/**
 * C_0A33_1355's pass over each character under player control as a game
 * minute passes (`status_minute_runtime.ts`): torches burn down, rings may
 * vanish, ailments wear off or bite. Only characters in the world take part;
 * a dead one is out of the party. What it prints goes to the character's
 * console log. Its rolls come from the clock's stream.
 */
function runStatusMinute(): void {
  let objectsChanged = false;
  for (const c of state.characters) {
    const progress = c.progress as AvatarProgressRuntime | undefined;
    if (!progress || !characterIsPresent(c)) continue;
    if (reviveIfDead(c)) { objectsChanged = true; continue; }
    const readied = readiedObjectsOf(String(c.character_id));
    const outcome = u6StatusMinuteRuntime({
      stats: progress.stats,
      readied: readied.map((obj) => ({ key: String(obj.object_key), type: Number(obj.type), frame: Number(obj.frame), amount: Number(obj.amount) })),
      minutes: 1, rand: clockOsiRand
    });
    // C_0A33_0FEB after the pass, unless a step struck since the last minute (IsSkipSomeTest).
    const id = String(c.character_id);
    if (!terrainStruckSinceMinute.has(id)) {
      const terrain = strikeTerrain(c, outcome.stats, clockOsiRand);
      if (terrain) {
        outcome.stats = terrain.stats;
        outcome.lines.push(...terrain.lines);
        outcome.changed = true;
      }
    }
    terrainStruckSinceMinute.delete(id);
    if (!outcome.changed) continue;
    progress.stats = outcome.stats;
    for (const { key, amount } of outcome.amounts) {
      const obj = readied.find((o) => String(o.object_key) === key);
      if (obj) persistObjectAmountRuntime(state, obj, amount);
    }
    for (const key of outcome.deleted) {
      const obj = readied.find((o) => String(o.object_key) === key);
      if (obj) deleteWorldObjectRuntime(state, obj);
    }
    objectsChanged ||= outcome.deleted.length > 0;
    for (const line of outcome.lines) pushAvatarConsoleLineRuntime(progress, line);
  }
  if (objectsChanged) refreshWorldObjectIndexes(state);
  runCreatureStatusMinute();
}

/**
 * C_0A33_1355's pass goes on over the creatures (`creature_ailments_runtime.ts`).
 * A poisoned slime that divides is told to the characters who see it.
 */
function runCreatureStatusMinute(): void {
  for (const creature of [...creatures.creatures]) {
    if (creature.hp <= 0) continue;
    u6CreatureMinuteRuntime(creature, clockOsiRand, (c, points) => {
      const { text } = u6LooseHpCreatureRuntime(creatures, c, points, clockOsiRand, (cc, x, y) => creatureCanStand(cc, x, y, cc.z, null));
      const lines = u6ConsoleLinesRuntime(text);
      if (!lines.length) return;
      for (const ch of charactersSeeing({ x: c.x, y: c.y, z: c.z })) {
        for (const line of lines) pushAvatarConsoleLineRuntime(ch.progress as AvatarProgressRuntime, line);
      }
    });
  }
}

/**
 * C_1E0F_4AFA / C_101C_0ACC: a dead character returns at its next turn,
 * healed, in Lord British's castle, with its readied objects in its bag
 * (`avatar_revive_runtime.ts`). Returns whether it was dead.
 */
function reviveIfDead(c: ServerCharacterRuntime): boolean {
  const progress = c.progress as AvatarProgressRuntime;
  if (!u6IsDeadRuntime(progress.stats)) return false;
  const id = String(c.character_id);
  for (const obj of state.worldObjects.active.filter((o: WorldObject) => heldByCharacter(o, id))) {
    const use = coordUseOfStatus(obj.status);
    if (use !== OBJ_COORD_USE_INVEN && use !== OBJ_COORD_USE_EQUIP) continue;
    const wanted = u6ReviveCoordUseRuntime(obj.type) === "equip" ? OBJ_COORD_USE_EQUIP : OBJ_COORD_USE_INVEN;
    if (use !== wanted) persistObjectCoordUseRuntime(state, obj, wanted);
  }
  // Multiplayer: the world goes on without the dead, so a vehicle ridden stays where it floats.
  if (progress.vehicle) setVehicleDown(progress);
  refreshWorldObjectIndexes(state);
  progress.stats = u6ReviveStatsRuntime(progress.stats, progress.karma);
  progress.position = { ...U6_REVIVE_POSITION };
  terrainStruckSinceMinute.delete(id);
  for (const line of U6_REVIVE_LINES) pushAvatarConsoleLineRuntime(progress, line);
  return true;
}

/** Characters that harmful ground struck as they stepped, since the last game minute (IsSkipSomeTest). */
const terrainStruckSinceMinute = new Set<string>();

/**
 * C_0A33_0FEB: the harmful ground under the character, if any, strikes it
 * (`terrain_damage_runtime.ts`). Returns the outcome when something changed.
 */
function strikeTerrain(c: ServerCharacterRuntime, stats: U6ActorStatsRuntime, rand: (lo: number, hi: number) => number) {
  const at = (c.progress as AvatarProgressRuntime).position;
  const objectTiles = findLocObjects(at.x, at.y, at.z).map((obj: WorldObject) => Number(obj.tile_id) & 0x7ff);
  const tile = u6TerrainDamageTileRuntime(state.mapRuntime?.tileAt(at.x, at.y, at.z) ?? 0, objectTiles, state.worldObjects.terrainType);
  if (tile === null) return null;
  const id = String(c.character_id);
  terrainStruckSinceMinute.add(id);
  const outcome = u6TerrainDamageRuntime({
    tile, name: String(c.name || ""), stats, rand,
    swampBoots: readiedObjectsOf(id).some((obj) => (Number(obj.type) & 0x3ff) === U6_OBJ_SWAMP_BOOTS)
  });
  return outcome.changed || outcome.lines.length > 0 ? outcome : null;
}

type ExplosionVictim = { character: ServerCharacterRuntime; name: string; stats: U6ActorStatsRuntime; order: number };

function explosionVictimsOf(characters: ServerCharacterRuntime[]): ExplosionVictim[] {
  return characters.map((c) => ({
    character: c, name: String(c.name || ""), stats: (c.progress as AvatarProgressRuntime).stats, order: state.characters.indexOf(c)
  }));
}

/** Explosion (C_2FC1_10D2) at the centre: the characters among `victims` its missiles reach (`trap_runtime.ts`). */
function explosionHits(centre: CellRuntime, victims: ExplosionVictim[]): ExplosionVictim[] {
  const tileFlags = state.worldObjects.tileFlags;
  const flagsAt = (x: number, y: number) => tileFlags?.[(state.mapRuntime?.tileAt(x, y, centre.z) || 0) & 0x7ff] ?? 0;
  return u6ExplosionHitsRuntime<ExplosionVictim>(centre.x, centre.y, {
    tileNos: (x, y) => (flagsAt(x, y) & 0x20) !== 0,
    tileWin: (x, y) => (flagsAt(x, y) & 0x08) !== 0,
    // Actors stand on top of the objects at their cell.
    cellEntries: (x, y) => [
      ...victims.filter((v) => {
        const at = (v.character.progress as AvatarProgressRuntime).position;
        return at.x === x && at.y === y && at.z === centre.z;
      }).map((v) => ({ actor: v, nos: false })),
      ...activeObjectsAnchoredAt(state, x, y, centre.z).map((obj: WorldObject) => ({
        actor: null, nos: ((tileFlags?.[Number(obj.tile_id) & 0x7ff] ?? 0) & 0x20) !== 0
      }))
    ],
    actorOrder: (v) => v.order
  });
}

/** Detonate's explosion: the characters in the world that it reaches. */
function explosionVictims(centre: CellRuntime, characters: ServerCharacterRuntime[]): ExplosionVictim[] {
  return explosionHits(centre, explosionVictimsOf(characters));
}

/**
 * C_27A1_28A3: the trap inside `target` springs on the character who opened
 * it and is deleted. A bomb or gas reaches every character in the world that
 * Explosion's missiles reach; NPCs are not hit (they have no hit points on
 * the server yet).
 */
function springWorldTrap(target: WorldObject, character: ServerCharacterRuntime, onMap: boolean) {
  const own = (character.progress as AvatarProgressRuntime).position;
  const centre = onMap ? { x: Number(target.x) | 0, y: Number(target.y) | 0, z: Number(target.z) | 0 } : own;
  const victims = explosionVictimsOf(charactersInWorld(character));
  const victim = victims.find((v) => v.character === character)!;
  const sprung = u6SpringTrapRuntime<ExplosionVictim>({
    rand: osiRand,
    victim,
    explosion: () => explosionHits(centre, victims)
  });
  if (sprung.kind === "bomb" || sprung.kind === "gas") {
    noteWorldEffect({ kind: "explosion", at: { x: centre.x, y: centre.y, z: centre.z }, tile: sprung.kind === "bomb" ? U6_TILE_BOMB_EXPLOSION : U6_TILE_GAS_EXPLOSION }, character);
  }
  const trapObject = containedObjectsInFindInvOrderRuntime(state, target)
    .find((obj) => (Number(obj.type) & 0x3ff) === 0x151 && qualityOf(obj) === 0x16);
  if (trapObject) deleteWorldObjectRuntime(state, trapObject);
  return {
    kind: sprung.kind,
    at: sprung.kind === "bomb" || sprung.kind === "gas" ? { x: centre.x, y: centre.y, z: centre.z } : null,
    hits: sprung.hits.map((hit) => ({
      character_id: String(hit.actor.character.character_id), name: hit.actor.name, damage: hit.damage,
      poisoned: hit.poisoned, killed: hit.killed, hp: hit.actor.stats.hp, severity: hit.severity
    }))
  };
}

function characterConversationState(character: ServerCharacterRuntime, requestId = "") {
  const progress = character.progress as AvatarProgressRuntime;
  return { ...state,
    nextSessionId: () => `${String(character.character_id)}:${++progress.conversation_seq}`,
    introState: { phase: progress.intro_phase },
    grantItem: (npcId: number, pc: number, owner: number, type: number, quality: number, quantity: number) => grantNpcItemRuntime(state, progress, {
      characterId: String(character.character_id), requestId, npcId, pc, owner, type, quality, quantity,
      baseTile: loadBaseTileMapForWorldObjectsRuntime(RUNTIME_DIR)[type & 1023]
    }),
    npcRuntime: { ...state.npcRuntime, talkFlags: progress.talk_flags, partySize: progress.party_members.length },
    changeKarma: (kind: "add" | "sub", amount: number) => {
      progress.karma = kind === "add" ? u6TalkAddKarmaRuntime(progress.karma, amount) : u6SubKarmaRuntime(progress.karma, amount);
    },
    talkVars: (npcId: number) => {
      const clock = state.worldClock;
      return {
        A: u6GetDexRuntime(progress.stats), D: clock.date_d, E: progress.stats.exp, I: u6GetIntRuntime(progress.stats),
        K: progress.karma, L: progress.speaks_gargish ? 1 : 0, M: clock.date_m, P: progress.stats.hp,
        Q: progress.on_quest, S: u6GetStrRuntime(progress.stats), Y: clock.date_y,
        W: state.npcPilotById.get(npcId)?.mode ?? (Number(state.npcBaseline.npcMode?.[npcId]) & 0xff)
      };
    },
    keepTalkVars: (varInt: readonly number[]) => {
      progress.on_quest = Number(varInt[TALK_VAR_Q]) & 0xff;
      progress.speaks_gargish = (Number(varInt[TALK_VAR_L]) & 0xff) !== 0;
    }
  };
}

/**
 * The conversation state with a talking creature (a guard, wisp or gargoyle) among the NPCs, so its
 * conversation loads as LoadConversation does for a temporary actor: by its type.
 */
function creatureTalkState<T extends { npcRuntimeById: Map<number, NpcRenderableEntry> }>(talk: T, creature: ServerCreatureRuntime | null): T {
  if (!creature) return talk;
  const baseTile = Number(worldBaseTiles()[creature.type & 0x3ff]) || 0;
  const entry: NpcRenderableEntry = {
    id: creature.id, x: creature.x, y: creature.y, z: creature.z, status: creature.alignment, npcStatus: creature.alignment,
    qual: 0, type: creature.type, frame: creature.frame, baseTile, tileId: (baseTile + creature.frame) & 0xffff, order: 0, source: "objlist"
  };
  return { ...talk, npcRuntimeById: new Map(talk.npcRuntimeById).set(creature.id, entry) };
}

/** VarInt['Q' - 0x37] and VarInt['L' - 0x37]. */
const TALK_VAR_Q = "Q".charCodeAt(0) - 0x37;
const TALK_VAR_L = "L".charCodeAt(0) - 0x37;

function prunePresence(state: ServerState, nowMs = requestTimeMs()): void {
  state.presence = prunePresenceRowsRuntime(state.presence, {
    nowMs,
    ttlMs: PRESENCE_TTL_MS
  });
}

function upsertPresenceRow(state: ServerState, row: PresenceRowRuntime, nowMs = requestTimeMs()): void {
  state.presence = upsertPresenceRowRuntime(state.presence, row, {
    nowMs,
    ttlMs: PRESENCE_TTL_MS
  });
}

function requireUser(state: ServerState, req: IncomingMessage, res: ServerResponse): ServerUserRuntime | null {
  const token = parseAuthHeaderRuntime(req.headers.authorization || "");
  if (!token) {
    sendError(res, 401, "auth_required", "Missing bearer token");
    return null;
  }
  const auth = findUserForBearerTokenRuntime({
    nowMs: requestTimeMs(),
    token,
    tokens: state.tokens,
    users: state.users
  });
  if (auth.code === "invalid") {
    sendError(res, 401, "auth_invalid", "Invalid or expired token");
    return null;
  }
  if (auth.code === "user_not_found") {
    sendError(res, 401, "auth_invalid", "Token user not found");
    return null;
  }
  return auth.user;
}

async function deliverEmail(toEmail: unknown, subject: unknown, bodyText: unknown, meta: EmailDeliveryMetaRuntime = {}) {
  return deliverEmailRuntime({
    appendLog: (delivery: EmailDeliveryLogRuntime) => appendJsonLineRuntime(FILES.emailOutbox, delivery),
    bodyText,
    connect: (options: NetConnectOpts) => net.connect(options),
    errorMessage,
    fetchImpl: fetch,
    fromEmail: EMAIL_FROM,
    meta,
    mode: EMAIL_MODE,
    nowIso,
    resendApiKey: EMAIL_RESEND_API_KEY,
    resendBaseUrl: EMAIL_RESEND_BASE_URL,
    smtpHelo: EMAIL_SMTP_HELO,
    smtpHost: EMAIL_SMTP_HOST,
    smtpPass: EMAIL_SMTP_PASS,
    smtpPort: EMAIL_SMTP_PORT,
    smtpRejectUnauthorized: process.env.VM_EMAIL_SMTP_REJECT_UNAUTHORIZED,
    smtpSecure: EMAIL_SMTP_SECURE,
    smtpTimeoutMs: EMAIL_SMTP_TIMEOUT_MS,
    smtpUser: EMAIL_SMTP_USER,
    subject,
    tlsConnect: (options: ConnectionOptions) => tls.connect(options),
    toEmail
  });
}

function runCriticalItemMaintenance(state: Pick<ServerState, "criticalPolicy">, payload: unknown) {
  const recoveryEvents = readJsonLinesRuntime(FILES.recoveriesLog);
  const emitted = runCriticalItemMaintenanceRuntime({
    criticalPolicy: state.criticalPolicy,
    nowIso: nowIso(),
    payload,
    recoveryEvents
  });
  for (const event of emitted) {
    appendJsonLineRuntime(FILES.recoveriesLog, event);
  }
  return emitted;
}

const state = loadState();
syncMoongates();
prunePresence(state);
persistState(state);

async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const routeAuth = serverRouteAuthRequirementRuntime({
    method: req.method,
    pathname: url.pathname
  });
  if (routeAuth === "preflight") {
    sendCorsPreflightRuntime(res);
    return;
  }

  if (req.method === "GET" && url.pathname === "/health") {
    if (updateAuthoritativeClock(state).advanced) persistPeriodicProgress();
    sendJson(res, 200, serverHealthPayloadRuntime({
      emailMode: EMAIL_MODE,
      now: nowIso(),
      tick: state.worldClock.tick,
      worldObjects: worldObjectMeta(state)
    }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/runtime/contract") {
    sendJson(res, 200, runtimeContractPayloadRuntime());
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/login") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const login = loginAccountRuntime({
      body,
      nowIso: nowIso(),
      nowMs: requestTimeMs(),
      randomHex: (bytes: number) => nodeCrypto.randomBytes(bytes).toString("hex"),
      tokens: state.tokens,
      users: state.users
    });
    if (!login.ok) {
      sendError(res, login.http, login.code, login.message);
      return;
    }
    // Ensure old sessions for this account do not survive re-login as ghost presences.
    state.presence = removePresenceForUserRuntime(state.presence, login.user.user_id, {
      nowMs: requestTimeMs(),
      ttlMs: PRESENCE_TTL_MS
    });
    persistState(state);
    sendJson(res, 200, {
      token: login.token,
      user: publicUserPayloadRuntime(login.user, { includeEmail: true, includeEmailVerified: true })
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/set-email") {
    const user = requireUser(state, req, res);
    if (!user) {
      return;
    }
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const emailSet = setAccountEmailRuntime(user, body && body.email);
    if (!emailSet.ok) {
      sendError(res, emailSet.http, emailSet.code, emailSet.message);
      return;
    }
    persistState(state);
    sendJson(res, 200, {
      user: publicUserPayloadRuntime(user, { includeEmail: true, includeEmailVerified: true })
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/send-email-verification") {
    const user = requireUser(state, req, res);
    if (!user) {
      return;
    }
    const email = normalizeEmailRuntime(user.email || "");
    if (!isValidEmailRuntime(email)) {
      sendError(res, 400, "bad_email", "set a valid email first");
      return;
    }
    const code = issueEmailVerificationCodeRuntime(user, {
      code: secureSixDigitEmailVerificationCodeRuntime((maxExclusive: number) => nodeCrypto.randomInt(maxExclusive)),
      issuedAt: nowIso(),
      expiresAtMs: requestTimeMs() + (1000 * 60 * 15)
    });
    const pendingVerification = user.email_verification;
    if (!pendingVerification) {
      sendError(res, 500, "verification_not_issued", "email verification could not be issued");
      return;
    }
    persistState(state);
    runAfterRequestQueue(async () => {
      try {
        const delivery = await deliverEmail(
          email,
          "VirtueMachine Email Verification",
          `Your VirtueMachine verification code is: ${code}`,
          { user_id: user.user_id, template: "verify_email" }
        );
        sendJson(res, 200, {
          ok: true,
          delivery_id: `${delivery.at}:${delivery.to}`,
          email: email,
          expires_at_ms: pendingVerification.expires_at_ms
        });
      } catch (err) {
        sendError(res, 502, "email_delivery_failed", errorMessage(err));
      }
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/verify-email") {
    const user = requireUser(state, req, res);
    if (!user) {
      return;
    }
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const verified = verifyAccountEmailRuntime(user, {
      code: body && body.code,
      nowMs: requestTimeMs()
    });
    if (!verified.ok) {
      if (verified.code === "verification_expired") {
        persistState(state);
      }
      sendError(res, verified.http, verified.code, verified.message);
      return;
    }
    persistState(state);
    sendJson(res, 200, {
      ok: true,
      user: publicUserPayloadRuntime(user, { includeEmail: true, includeEmailVerified: true })
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/change-password") {
    const user = requireUser(state, req, res);
    if (!user) {
      return;
    }
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const passwordChanged = changeAccountPasswordRuntime(user, {
      oldPassword: body && body.old_password,
      newPassword: body && body.new_password
    });
    if (!passwordChanged.ok) {
      sendError(res, passwordChanged.http, passwordChanged.code, passwordChanged.message);
      return;
    }
    persistState(state);
    sendJson(res, 200, {
      ok: true,
      user: publicUserPayloadRuntime(user)
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/reset-password") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const user = state.users.find(u => String(u.username) === String(result.body.username || "").trim().toLowerCase());
    if (!user || !resetAccountPasswordRuntime(user, String(result.body.reset_token || ""), String(result.body.new_password || ""), requestTimeMs())) {
      sendError(res, 400, "invalid_reset", "Reset token is invalid or expired"); return;
    }
    state.tokens = state.tokens.filter(t => t.user_id !== user.user_id);
    persistState(state);
    sendJson(res, 200, { ok: true }); return;
  }

  if (req.method === "GET" && url.pathname === "/api/auth/recover-password") {
    const recovery = passwordRecoveryAccountRuntime({
      username: url.searchParams.get("username") || "",
      email: url.searchParams.get("email") || "",
      users: state.users
    });
    if (!recovery.ok) {
      sendError(res, recovery.http, recovery.code, recovery.message);
      return;
    }
    const resetToken = issuePasswordResetRuntime(recovery.user, requestTimeMs());
    persistState(state);
    const userPayload = publicUserPayloadRuntime(recovery.user, { includeEmail: true, includeEmailVerified: true });
    runAfterRequestQueue(async () => {
      try {
        const delivery = await deliverEmail(
          recovery.email,
          "VirtueMachine Password Recovery",
          [
            `Your VirtueMachine password reset token is: ${resetToken}`,
            "This token expires in 15 minutes and can be used once.",
            "Enter it in the password reset form to choose a new password."
          ].join("\n"),
          { user_id: recovery.user.user_id, template: "recover_password" }
        );
        sendJson(res, 200, { user: userPayload, delivered: true, delivery_id: `${delivery.at}:${delivery.to}` });
      } catch (err) {
        sendError(res, 502, "email_delivery_failed", errorMessage(err));
      }
    });
    return;
  }

  const user = routeAuth === "authenticated" ? requireUser(state, req, res) : null;
  if (!user) {
    return;
  }

  const adminMutation = (req.method === "POST" && ["/api/world/objects/reset", "/api/world/objects/reload-baseline", "/api/world/critical-items/maintenance"].includes(url.pathname))
    || (req.method === "PUT" && ["/api/world/snapshot", "/api/world/critical-items/policy"].includes(url.pathname));
  if (adminMutation && !String(process.env.VM_NET_ADMIN_USERS || "").split(",").map(name => name.trim().toLowerCase()).includes(String(user.username).toLowerCase())) {
    sendError(res, 403, "admin_required", "World maintenance requires an administrator account"); return;
  }

  if (req.method === "GET" && url.pathname === "/api/characters") {
    sendJson(res, 200, { characters: listUserCharactersRuntime(state.characters, user.user_id) });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/characters") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const nameValidation = validateCharacterNameRuntime(body);
    if (!nameValidation.ok) {
      sendError(res, nameValidation.http, nameValidation.code, nameValidation.message);
      return;
    }

    const c = {
      character_id: nodeCrypto.randomUUID(),
      user_id: user.user_id,
      name: nameValidation.name,
      created_at: nowIso(),
      updated_at: nowIso(),
      snapshot_meta: {
        schema_version: 1,
        sim_core_version: "unknown",
        saved_tick: 0,
        snapshot_hash: null
      },
      snapshot_base64: null,
      progress: migrateLegacyAvatarRuntime(null, state.npcBaseline.talkFlags || [], state.npcBaseline.party.slice(0, state.npcBaseline.partySize), avatarBaselineStats(state.npcBaseline), state.npcBaseline.karma)
    };
    state.characters.push(c);
    persistState(state);
    sendJson(res, 201, characterCreatedPayloadRuntime(c));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/critical-items/policy") {
    sendJson(res, 200, criticalPolicyPayloadRuntime(state.criticalPolicy));
    return;
  }

  if (req.method === "PUT" && url.pathname === "/api/world/critical-items/policy") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const policyValidation = validateCriticalPolicyBodyRuntime(body);
    if (!policyValidation.ok) {
      sendError(res, policyValidation.error.http, policyValidation.error.code, policyValidation.error.message);
      return;
    }
    state.criticalPolicy = normalizeCriticalPolicyRuntime(policyValidation.policy);
    persistState(state);
    sendJson(res, 200, criticalPolicyPayloadRuntime(state.criticalPolicy));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/critical-items/maintenance") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const events = runCriticalItemMaintenance(state, body || {});
    sendJson(res, 200, criticalMaintenancePayloadRuntime(events));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/avatar") {
    const character = requireCharacter(user, url.searchParams.get("actor_id"), res);
    if (!character) return;
    sendJson(res, 200, { character_id: character.character_id, progress: character.progress, checkpoint: stateCheckpoint }); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/doors/state") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const body = result.body;
    const character = requireCharacter(user, body.actor_id, res);
    if (!character) return;
    if (typeof body.open !== "boolean") { sendError(res, 400, "bad_door_state", "open must be a boolean"); return; }
    const targetKey = String(body.target_key || "");
    const progress = character.progress as AvatarProgressRuntime;
    const receipt = beginTurnReceipt(res, character, body.request_id, { action: "door", actorId: character.character_id, targetKey, open: body.open });
    if (!receipt) return;
    const target = findActiveObjectByKey(state, targetKey);
    if (!target || coordUseOfStatus(target.status) !== OBJ_COORD_USE_LOCXYZ) {
      sendError(res, 404, "object_not_found", "World door not found"); return;
    }
    const actor = progress.position;
    const anchor = nearestFootprintCell(target, actor);
    const decision = applyCanonicalDoorState({ type: Number(target.type), frame: Number(target.frame), open: body.open, actor, anchor });
    if (!decision.ok) { sendError(res, decision.http || 409, decision.code || "door_failed", decision.message || "Door interaction failed"); return; }
    persistObjectFrameRuntime(state, target, decision.frame);
    refreshWorldObjectIndexes(state);
    const payload = { ok: true, target: { ...target }, open: body.open, door_revision: (stateCheckpoint?.seq || 0) + 1 };
    receipt.commit(payload);
    persistState(state);
    sendJson(res, 200, payload); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/objects/ready") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const body = result.body;
    const character = requireCharacter(user, body.actor_id, res);
    if (!character) return;
    if (typeof body.ready !== "boolean") { sendError(res, 400, "bad_ready", "ready must be a boolean"); return; }
    const targetKey = String(body.target_key || "");
    const progress = character.progress as AvatarProgressRuntime;
    const receipt = beginTurnReceipt(res, character, body.request_id, { action: "ready", actorId: character.character_id, targetKey, ready: body.ready });
    if (!receipt) return;
    const target = findActiveObjectByKey(state, targetKey);
    // Ready takes an object from the bag, Unready one from the paperdoll; both only the holder's own.
    const wanted = body.ready ? OBJ_COORD_USE_INVEN : OBJ_COORD_USE_EQUIP;
    if (!target || !heldByCharacter(target, String(character.character_id)) || coordUseOfStatus(target.status) !== wanted) {
      sendError(res, 404, "object_not_found", body.ready ? "No such object in the bag" : "No such readied object"); return;
    }
    const payload = body.ready ? readyHeldObject(target, character) : unreadyHeldObject(target, character);
    receipt.commit(payload);
    persistState(state);
    sendJson(res, 200, payload); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/actors/use") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const body = result.body;
    const character = requireCharacter(user, body.actor_id, res);
    if (!character) return;
    const npcId = Number(body.npc_id);
    const receipt = beginTurnReceipt(res, character, body.request_id, { action: "use_actor", actorId: character.character_id, npcId });
    if (!receipt) return;
    if (npcId >= CREATURE_ID_FIRST) {
      const creature = creatures.creatures.find((c) => c.id === npcId);
      if (!creature) { sendError(res, 404, "actor_not_found", "Actor not found"); return; }
      if (creature.type !== U6_OBJ_HORSE) { sendError(res, 400, "not_usable", "Not usable"); return; }
      const payload = useHorse(character, creature);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    const place = Number.isInteger(npcId) ? actorPlaceRuntime(npcId) : null;
    if (!place) { sendError(res, 404, "actor_not_found", "Actor not found"); return; }
    const payload = useActor(character, place);
    if (!payload) { sendError(res, 400, "not_usable", "Not usable"); return; }
    receipt.commit(payload);
    if (payload.changed) persistState(state);
    sendJson(res, 200, payload); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/objects/use") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const body = result.body;
    const character = requireCharacter(user, body.actor_id, res);
    if (!character) return;
    const targetKey = String(body.target_key || "");
    const progress = character.progress as AvatarProgressRuntime;
    const receipt = beginTurnReceipt(res, character, body.request_id, {
      action: "use", actorId: character.character_id, targetKey,
      ...(body.direction !== undefined ? { direction: body.direction } : {}),
      ...(body.whom !== undefined ? { whom: body.whom } : {}),
      ...(body.where !== undefined ? { where: body.where } : {}),
      ...(body.wish !== undefined ? { wish: body.wish } : {}),
      ...(body.mantra !== undefined ? { mantra: body.mantra } : {})
    });
    if (!receipt) return;
    if (targetKey === U6_ABOARD_TARGET_KEY && progress.horse) {
      const payload = useMountedSelf(character);
      receipt.commit(payload);
      persistState(state);
      sendJson(res, 200, payload); return;
    }
    if (targetKey === U6_ABOARD_TARGET_KEY) {
      if (!progress.vehicle) { sendError(res, 404, "object_not_found", "Not aboard a vehicle"); return; }
      const payload = useVehicle(null, character, true);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    const target = findActiveObjectByKey(state, targetKey);
    const onMap = !!target && coordUseOfStatus(target.status) === OBJ_COORD_USE_LOCXYZ;
    // Carried objects are only usable by the character holding them.
    if (!target || (!onMap && !heldByCharacter(target, String(character.character_id)))) {
      sendError(res, 404, "object_not_found", "Object not found"); return;
    }
    if (u6UseRefusedAboardRuntime(Number(target.type), progress.vehicle, false)) {
      const payload = {
        ...idleUseResult(target), ok: false, message: WORLD_USE_MESSAGE.TEXT, message_text: U6_NOT_ABOARD_SHIP,
        object_revision: (stateCheckpoint?.seq || 0) + 1
      };
      receipt.commit(payload);
      sendJson(res, 200, payload); return;
    }
    if (isU6PotionTypeRuntime(target.type)) {
      const payload = usePotion(target, character, onMap, body.whom);
      if (!payload) { sendError(res, 400, "bad_whom", `whom must be a cell within ${POTION_SELECT_RANGE} of the drinker`); return; }
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_ORB_OF_THE_MOONS) {
      const payload = useOrbOfTheMoons(target, character, onMap, body.where);
      if (!payload) { sendError(res, 400, "bad_where", `where must be a cell within ${U6_ORB_SELECT_RANGE} of the user`); return; }
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if (isU6TorchTypeRuntime(target.type)) {
      const payload = useTorch(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if (isU6RuneTypeRuntime(target.type)) {
      const mantra = typeof body.mantra === "string" ? body.mantra.slice(0, U6_MANTRA_MAX_CHARS) : undefined;
      const payload = useRune(target, character, onMap, mantra);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_MOONSTONE || (onMap && (Number(target.type) & 0x3ff) === U6_OBJ_LADDER)) {
      const payload = (Number(target.type) & 0x3ff) === U6_OBJ_MOONSTONE ? useMoonstone(target, character, onMap) : useLadder(target, character);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_CRYSTAL_BALL) {
      const payload = useCrystalBall(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if (u6IsBoardableBoatRuntime(target.type)) {
      const payload = useVehicle(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_CANNON) {
      const payload = useCannon(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_POWDER_KEG) {
      const payload = usePowderKeg(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_VORTEX_CUBE) {
      const payload = useVortexCube(target, character, onMap);
      receipt.commit(payload);
      sendJson(res, 200, payload); return;
    }
    const instrument = u6InstrumentSoundRuntime(Number(target.type));
    if (instrument !== null) {
      const payload = useInstrument(target, character, onMap, instrument);
      receipt.commit(payload);
      sendJson(res, 200, payload); return;
    }
    if ([U6_OBJ_BELL, U6_OBJ_BELL_PULL].includes(Number(target.type) & 0x3ff)) {
      const payload = useBell(target, character, onMap);
      receipt.commit(payload);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_BALLOON) {
      const payload = useDeflatedBalloon(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_BALLOON_PLANS) {
      const payload = useBalloonPlans(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_PEER_GEM) {
      const payload = usePeerGem(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_SILVER_HORN) {
      const payload = useSilverHorn(target, character, onMap);
      receipt.commit(payload);
      if (payload.changed) persistState(state);
      sendJson(res, 200, payload); return;
    }
    if ((Number(target.type) & 0x3ff) === U6_OBJ_TELESCOPE) {
      const dir = Number(body.direction);
      const payload = useTelescope(target, character, onMap, body.direction === undefined ? undefined : Number.isInteger(dir) && dir >= 0 && dir <= 7 ? dir : null);
      if (!payload) { sendError(res, 400, "bad_direction", "direction must be 0 to 7"); return; }
      receipt.commit(payload);
      sendJson(res, 200, payload); return;
    }
    if (isU6DigToolTypeRuntime(target.type)) {
      const dir = Number(body.direction);
      const payload = useDigTool(target, character, onMap, body.direction === undefined ? undefined : Number.isInteger(dir) && dir >= 0 && dir <= 7 ? dir : null);
      if (!payload) { sendError(res, 400, "bad_direction", "direction must be 0 to 7"); return; }
      receipt.commit(payload);
      persistState(state);
      sendJson(res, 200, payload); return;
    }
    if (isU6HouseholdUseTypeRuntime(target.type) || (onMap && isU6MechanismUseTypeRuntime(target.type))) {
      const wish = typeof body.wish === "string" ? body.wish.slice(0, U6_FOUNTAIN_WISH_MAX_CHARS) : undefined;
      const payload = isU6HouseholdUseTypeRuntime(target.type) ? useHouseholdObject(target, character, onMap, wish) : useMechanismObject(target, character);
      receipt.commit(payload);
      persistState(state);
      sendJson(res, 200, payload); return;
    }
    const actor = progress.position;
    const anchor = onMap ? nearestFootprintCell(target, actor) : actor;
    const trapped = containerHasTrapRuntime(state, target);
    const decision = applyCanonicalWorldUse({
      type: Number(target.type), frame: Number(target.frame), onMap, actor, anchor,
      top: onMap ? useBlockerAt(target, character) : null,
      trapped
    });
    const type = Number(target.type) & 0x3ff;
    if (!decision.ok && decision.code !== "use_not_now" && decision.code !== "interaction_out_of_range") {
      sendError(res, decision.http, decision.code, decision.message); return;
    }
    // "Not now!" and "Out of range!" are ordinary console results in the original, not failures.
    // The trap springs before the handler sets the opened frame.
    const trap = decision.ok && decision.message === WORLD_USE_MESSAGE.TRAP ? springWorldTrap(target, character, onMap) : null;
    const frameChanged = decision.ok && decision.frame !== Number(target.frame);
    if (frameChanged) persistObjectFrameRuntime(state, target, decision.frame);
    // C_27A1_09A1: searching an open container spills its contents onto its cell.
    const found = decision.ok && decision.spill ? spillContainerContentsRuntime(state, target) : [];
    // C_27A1_5F43: food is eaten, one of a stack at a time.
    const usedUp = decision.ok && decision.consume && !useUpOneRuntime(state, target);
    const consumed = decision.ok && decision.consume;
    if (frameChanged || found.length > 0 || trap || consumed) refreshWorldObjectIndexes(state);
    const message = decision.ok ? decision.message : decision.useMessage;
    const payload = {
      ok: decision.ok, target: { ...target }, message, message_text: worldUseMessageTextRuntime(message, type),
      search: decision.ok && decision.search, found: found.map((obj) => ({ ...obj })), trap,
      consumed, used_up: usedUp,
      changed: frameChanged || found.length > 0 || !!trap || consumed, object_revision: (stateCheckpoint?.seq || 0) + 1
    };
    receipt.commit(payload);
    persistState(state);
    sendJson(res, 200, payload); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/objects/use-on") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const body = result.body;
    const character = requireCharacter(user, body.actor_id, res);
    if (!character) return;
    const toolKey = String(body.tool_key || "");
    const targetKey = String(body.target_key || "");
    const progress = character.progress as AvatarProgressRuntime;
    const receipt = beginTurnReceipt(res, character, body.request_id, { action: "use_on", actorId: character.character_id, toolKey, targetKey });
    if (!receipt) return;
    const characterId = String(character.character_id);
    const reachable = (obj: WorldObject | null): obj is WorldObject => !!obj
      && (coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ || heldByCharacter(obj, characterId));
    const tool = findActiveObjectByKey(state, toolKey);
    const target = findActiveObjectByKey(state, targetKey);
    if (!reachable(tool) || !reachable(target)) { sendError(res, 404, "object_not_found", "Object not found"); return; }
    if (!isWorldUseKeyTypeRuntime(tool.type)) { sendError(res, 400, "use_not_key", "Only keys and lock picks are used on something"); return; }
    const payload = useKeyOnWorldObject(tool, target, progress);
    if ("error" in payload) { sendError(res, payload.error.http, payload.error.code, payload.error.message); return; }
    receipt.commit(payload);
    if (payload.changed) persistState(state);
    sendJson(res, 200, payload); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/objects/look") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const body = result.body;
    const character = requireCharacter(user, body.actor_id, res);
    if (!character) return;
    const targetKey = String(body.target_key || "");
    const progress = character.progress as AvatarProgressRuntime;
    const receipt = beginTurnReceipt(res, character, body.request_id, { action: "look", actorId: character.character_id, targetKey });
    if (!receipt) return;
    if (targetKey === U6_ABOARD_TARGET_KEY) {
      // The vehicle ridden is Party[Active]: seen, never searched.
      if (!progress.vehicle) { sendError(res, 404, "object_not_found", "Not aboard a vehicle"); return; }
      const payload = {
        ok: true, target: vehicleObjectView(progress.vehicle, progress.position), weight: 0, readable: null, search: null,
        changed: false, object_revision: (stateCheckpoint?.seq || 0) + 1
      };
      receipt.commit(payload);
      sendJson(res, 200, payload); return;
    }
    const target = findActiveObjectByKey(state, targetKey);
    const onMap = !!target && coordUseOfStatus(target.status) === OBJ_COORD_USE_LOCXYZ;
    if (!target || (!onMap && !heldByCharacter(target, String(character.character_id)))) {
      sendError(res, 404, "object_not_found", "Object not found"); return;
    }
    const payload = lookAtWorldObject(target, onMap, progress.position);
    receipt.commit(payload);
    if (payload.changed) persistState(state);
    sendJson(res, 200, payload); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/avatar/move") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const character = requireCharacter(user, result.body.actor_id, res);
    if (!character) return;
    // A step asked before the last ones are paid for goes back on the queue until they are,
    // so the stepper waits without holding up anyone else's requests.
    const paceKey = String(character.character_id);
    const nowMs = requestTimeMs();
    const wait = u6MoveWaitMsRuntime(moveReadyAtMs.get(paceKey) ?? 0, nowMs);
    if (wait > 0) { setTimeout(() => enqueueRequest(req, res), wait); return; }
    const progress = character.progress as AvatarProgressRuntime;
    // A dead character's turn is its return to Lord British's castle; the step is used up.
    const fresh = Number(result.body.seq) === progress.movement_seq + 1;
    const revived = fresh && reviveIfDead(character);
    // A character with no turn (paralyzed, asleep, dead) or charmed stays put; the step is used up.
    // Nor does one a guard is waiting on (C_1E0F_3B60's question).
    const takesTurn = fresh && !revived && u6ActorRespondsRuntime(progress.stats) && !pendingArrests.has(paceKey);
    const before = { ...progress.position };
    const vehicle = progress.vehicle;
    let asked = { dx: Number(result.body.dx), dy: Number(result.body.dy) };
    const stagger = takesTurn && u6DirOfStepRuntime(asked.dx, asked.dy) >= 0 ? u6DrunkStaggerRuntime(progress.drunk_counter, osiRand) : null;
    if (stagger !== null) {
      pushAvatarConsoleLineRuntime(progress, U6_HIC);
      asked = { dx: U6_DIR_INCR_X[stagger], dy: U6_DIR_INCR_Y[stagger] };
    }
    const step = vehicleStep(vehicle, before, asked.dx, asked.dy);
    const canStepTo = (x: number, y: number, z: number) => takesTurn && !step.noWind
      && x >= 0 && x < 1024 && y >= 0 && y < 1024 && z >= 0 && z <= 5
      && canAvatarStepInto(state, { to_x: x, to_y: y, to_z: z }, u6MoverRuntime(vehicle),
        vehicle ? { x: before.x, y: before.y, facing: u6ShipFacingRuntime(vehicle.frame) } : null)
      && !creatureAt(x, y, z) && !riderRearAt(x, y, z, character);
    try {
      applyAvatarMoveRuntime(progress, { seq: Number(result.body.seq), dx: step.dx, dy: step.dy },
        (x, y, z) => canStepTo(x, y, z) && !u6StepSqueezedRuntime(step.dx, step.dy, (ox, oy) => canStepTo(before.x + ox, before.y + oy, z)));
    } catch { sendError(res, 409, "invalid_move_command", "Movement sequence or direction is invalid"); return; }
    if (takesTurn && step.noWind) pushAvatarConsoleLineRuntime(progress, U6_NO_WIND);
    const moved = progress.position.x !== before.x || progress.position.y !== before.y || progress.position.z !== before.z;
    // A step is paid for where it starts; a blocked one costs nothing, and no wind ends the turn.
    const points = moved ? stepPoints(vehicle, before, u6DirOfStepRuntime(step.dx, step.dy), !!progress.horse) : takesTurn && step.noWind ? progress.stats.dex : 0;
    if (points > 0) {
      moveReadyAtMs.set(paceKey, u6MoveReadyAfterStepRuntime(moveReadyAtMs.get(paceKey) ?? 0, nowMs, u6StepPaceMsRuntime(points, progress.stats.dex, MOVE_ROUND_MS)));
    }
    if (moved && vehicle) {
      // MoveObj, SetDirection, then C_1E0F_0664 turns it.
      vehicle.dir = u6DirOfStepRuntime(step.dx, step.dy);
      vehicle.frame = u6VehicleFrameAfterStepRuntime(vehicle.type, vehicle.frame, vehicle.dir);
    } else if (moved) {
      if (progress.horse) rideStep(progress, u6DirOfStepRuntime(step.dx, step.dy));
      // MoveObj ends in C_0A33_0FEB: stepping onto harmful ground strikes at once.
      const terrain = strikeTerrain(character, progress.stats, osiRand);
      if (terrain) {
        progress.stats = terrain.stats;
        for (const line of terrain.lines) pushAvatarConsoleLineRuntime(progress, line);
      }
      stepTrigger(character);
      // PartyEnter (C_101C_0572) dismounts the party as it goes up or down; the horse stays above.
      if (progress.horse && progress.position.z !== before.z) dismountHorse(character, before);
    }
    updateAuthoritativeClock(state);
    if (moved) refreshCreatures();
    persistState(state);
    sendJson(res, 200, { progress, checkpoint: stateCheckpoint }); return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/presence/heartbeat") {
    const runtimeContract = runtimeContractFromHeadersRuntime(req.headers);
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const sessionValidation = validatePresenceSessionIdRuntime(body);
    if (!sessionValidation.ok) {
      sendError(res, sessionValidation.error.http, sessionValidation.error.code, sessionValidation.error.message);
      return;
    }
    const character = requireCharacter(user, body.character_id || body.actor_id, res);
    if (!character) return;
    const { position } = character.progress as AvatarProgressRuntime;
    const nowMs = requestTimeMs();
    const { clock } = updateAuthoritativeClock(state);
    const row = buildPresenceHeartbeatRowRuntime({
      body: {
        ...body, character_name: character.name, map_x: position.x, map_y: position.y, map_z: position.z,
        vehicle_tile: riddenTile(character.progress as AvatarProgressRuntime)
      },
      clockTick: clock.tick,
      nowMs,
      runtimeContract,
      userId: user.user_id,
      username: user.username
    });
    upsertPresenceRow(state, row, nowMs);
    persistPeriodicProgress();
    sendJson(res, 200, presenceHeartbeatAckPayloadRuntime({
      now: nowIso(),
      tick: clock.tick,
      runtimeContract
    }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/presence/leave") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const sessionValidation = validatePresenceSessionIdRuntime(body);
    if (!sessionValidation.ok) {
      sendError(res, sessionValidation.error.http, sessionValidation.error.code, sessionValidation.error.message);
      return;
    }
    const removed = removePresenceSessionRuntime(state.presence, {
      nowMs: requestTimeMs(),
      sessionId: sessionValidation.sessionId,
      ttlMs: PRESENCE_TTL_MS,
      userId: user.user_id
    });
    state.presence = removed.rows;
    persistState(state);
    sendJson(res, 200, presenceLeaveAckPayloadRuntime(removed.key));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/clock") {
    const runtimeContract = runtimeContractFromHeadersRuntime(req.headers);
    const { clock, advanced } = updateAuthoritativeClock(state);
    if (advanced) persistPeriodicProgress();
    refreshCreatures();
    const character = ownedCharacterRuntime(state.characters, String(user.user_id), req.headers["x-vm-character-id"]);
    const position = character?.progress?.position;
    // `door_states` carries every nearby object whose Use handler can change its frame (doors, lights, chests).
    const doorStates = position ? state.worldObjects.active.filter((obj: WorldObject) =>
      isWorldUsePortedTypeRuntime(obj.type) && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ &&
      obj.z === position.z && Math.max(Math.abs(Number(obj.x) - position.x), Math.abs(Number(obj.y) - position.y)) <= 12) : [];
    sendJson(res, 200, { ...worldClockPayloadRuntime({
      clock,
      introState: { phase: ownedCharacterRuntime(state.characters, String(user.user_id), req.headers["x-vm-character-id"])?.progress?.intro_phase || INTRO_PHASE_POST },
      npcStates: state.npcStates,
      npcOverrides: state.npcPilot,
      runtimeContract
    }), door_states: doorStates, door_revision: stateCheckpoint?.seq || 0, world_objects_revision: state.worldObjects.revision || 0,
    wind_dir: u6WindAtLevelRuntime(clock.wind_dir, Number(position?.z) || 0),
    effects: worldEffectsSeenFrom(position), effects_seq: worldEffectSeq,
    creatures: creaturesSeenFrom(position),
    // A guard has the character and waits on its answer, Y or N (`/api/world/arrest`).
    arrest: !!character && pendingArrests.has(String(character.character_id)),
    // What the world printed to the character as time passed; the client prints lines newer than it has seen.
    console: (character?.progress as AvatarProgressRuntime | undefined)?.console_log ?? [] });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/arrest") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const character = requireCharacter(user, result.body.actor_id, res);
    if (!character) return;
    const id = String(character.character_id);
    const guardId = pendingArrests.get(id);
    if (guardId === undefined) { sendError(res, 409, "no_arrest", "No guard is waiting on an answer"); return; }
    const answer = u6ArrestAnswerRuntime(result.body.answer);
    if (!answer) { sendError(res, 400, "invalid_answer", "The answer is Y or N"); return; }
    pendingArrests.delete(id);
    const progress = character.progress as AvatarProgressRuntime;
    let lines: readonly string[];
    if (answer === "Y") {
      goToJail(character);
      lines = U6_GOTO_JAIL_LINES;
    } else {
      // C_2337_1B0E again (SubKarma(5)), then the guards turn on the character.
      progress.karma = u6SubKarmaRuntime(progress.karma, U6_STOP_THIEF_KARMA);
      hueAndCry(character);
      u6ResistArrestRuntime(creatures, creatures.creatures.find((c) => c.id === guardId) ?? null, id);
      lines = U6_RESIST_ARREST_LINES;
    }
    persistState(state);
    sendJson(res, 200, {
      ok: true, answer: answer === "Y" ? U6_ARREST_YES : U6_ARREST_NO, lines,
      position: { ...progress.position }, karma: progress.karma
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/attack") {
    const result = await readBodyOrBadJson(req, res);
    if (!result.ok) return;
    const character = requireCharacter(user, result.body.actor_id, res);
    if (!character) return;
    const id = String(character.character_id);
    const weaponIndex = Number(result.body.weapon_index) | 0;
    // COMBAT_attack's blows, one for each readied weapon, cost SubMov(10) once: paid with the first,
    // and the first waits on the last step or attack as a step does. A later weapon strikes only
    // as the one after the last blow, so it cannot be used to strike without paying.
    const expected = attackNextWeapon.get(id) ?? 0;
    attackNextWeapon.delete(id);
    if (weaponIndex !== 0 && weaponIndex !== expected) {
      sendError(res, 409, "invalid_weapon", "That weapon does not strike now"); return;
    }
    const nowMs = requestTimeMs();
    if (weaponIndex === 0) {
      const wait = u6MoveWaitMsRuntime(moveReadyAtMs.get(id) ?? 0, nowMs);
      if (wait > 0) { setTimeout(() => enqueueRequest(req, res), wait); return; }
    }
    const progress = character.progress as AvatarProgressRuntime;
    if (!u6ActorRespondsRuntime(progress.stats) || pendingArrests.has(id)) {
      sendError(res, 409, "no_turn", `${String(character.name || "")} fails to respond.`); return;
    }
    if (u6VerbRefusedAboardRuntime("attack", progress.vehicle)) {
      sendError(res, 409, "refused_aboard", "Attack-Not while aboard ship!"); return;
    }
    const x = Number(result.body.x) | 0;
    const y = Number(result.body.y) | 0;
    const at = progress.position;
    const held = state.worldObjects.active.filter((obj) => heldByCharacter(obj, id));
    // Aboard, Party[Active] is the ship, which readies nothing: it strikes with its cannons (C_2337_27C5).
    const ship = progress.vehicle;
    const weapons = ship ? [] : u6ReadiedWeaponsRuntime(readiedObjectsOf(id).map((obj) => ({ obj, type: Number(obj.type) & 0x3ff })));
    if (weaponIndex < 0 || (weaponIndex > 0 && weaponIndex >= weapons.length)) {
      sendError(res, 400, "invalid_weapon", "No such readied weapon"); return;
    }
    const weapon = weapons[weaponIndex] ?? null;
    const self = characterCells(progress).some((cell) => cell.x === x && cell.y === y);
    // The ship's bow or stern, off the map while it is ridden, as C_2337_08F1 would find it there.
    const ownPart = ship && (ship.type & 0x3ff) === U6_OBJ_SHIP
      ? u6ShipPartsRuntime(ship.frame).find((part) => at.x + part.dx === x && at.y + part.dy === y) ?? null : null;
    const creature = self || ownPart ? null : creatureAt(x, y, at.z);
    if (!self && !ownPart && !creature && unstruckActorAt(x, y, at.z, character)) {
      sendError(res, 422, "attack_not_ported", "Attacking this target is not ported yet"); return;
    }
    // C_2337_08F1: with no actor there, an object on the cell, else the cell itself.
    const object = self || ownPart || creature ? null : struckObjectAt(x, y, at.z);
    let trap: ReturnType<typeof springWorldTrap> | null = null;
    const ammunition = weapon ? u6AmmunitionForRuntime(weapon.type) : null;
    const blow = u6PlayerBlowRuntime(creatures, {
      attacker: {
        key: id, type: ship ? ship.type : progress.horse ? U6_OBJ_HORSE_WITH_RIDER : U6_OBJ_AVATAR, x: at.x, y: at.y,
        ...(ship ? { dir: u6VehicleDirRuntime(ship) } : {}),
        str: u6GetStrRuntime(progress.stats), dex: u6GetDexRuntime(progress.stats), int: u6GetIntRuntime(progress.stats),
        alignment: U6_ALIGNMENT.GOOD
      },
      weapon: weapon ? { type: weapon.type, name: objectLookName(weapon.type, Number(weapon.obj.frame)) } : null,
      hasAmmunition: ammunition !== null && held.some((obj) => (Number(obj.type) & 0x3ff) === ammunition),
      // TestObj: every bolt carried, all stacks together (GetQuan of each).
      ammunitionCount: ammunition === null ? 0
        : held.filter((obj) => (Number(obj.type) & 0x3ff) === ammunition).reduce((n, obj) => n + (Number(obj.amount) | 0), 0),
      at: { x, y },
      target: self ? { kind: "self" } : ownPart ? { kind: "own", name: objectLookName(U6_OBJ_SHIP, ownPart.frame) }
        : creature ? { kind: "creature", creature } : object ?? emptyCellTarget(x, y, at.z),
      rand: osiRand,
      nameOf: objectLookName,
      canStand: (c, cx, cy) => creatureCanStand(c, cx, cy, c.z, null),
      missile: {
        // C_2337_0B99's protTile: the weapon's, or the ship's cannonball (TIL_18F).
        tile: weapon
          ? u6MissileTileRuntime(weapon.type, Number(weapon.obj.tile_id) & 0x7ff, (t) => worldBaseTiles()[t] ?? 0)
          : ship ? u6MissileTileRuntime(ship.type, 0, (t) => worldBaseTiles()[t] ?? 0) : 0,
        enters: (mx, my, adjacent) => missileEnters(mx, my, at.z, adjacent),
        at: (mx, my) => missileCellAt(mx, my, at.z, character),
        baseTileOf: (t) => worldBaseTiles()[t] ?? 0
      },
      broken: (struck) => {
        // FindInvType(OBJ_151, SPELL_16): the trap springs (C_27A1_28A3) on the one who broke it.
        const obj = objectByKey(struck.key);
        if (!obj || !containerHasTrapRuntime(state, obj)) return "";
        trap = springWorldTrap(obj, character, true);
        return `${worldTrapLinesRuntime(trap).join("\n")}\n`;
      }
    });
    if (!blow) { sendError(res, 422, "attack_not_ported", "Missile attacks are not ported yet"); return; }
    settleSlimes();
    if (ship && blow.turnedTo !== undefined) ship.dir = blow.turnedTo;
    progress.stats.exp = u6AddExperienceRuntime(progress.stats.exp, blow.exp);
    if (blow.karmaLoss) progress.karma = u6SubKarmaRuntime(progress.karma, blow.karmaLoss);
    if (blow.hueAndCry) hueAndCry(character);
    let inventoryChanged = blow.weaponBroke;
    if (blow.ammunitionUsed !== null) {
      // FindInvType: the first stack of arrows or bolts; SubQuan by those taken, or DeleteObj it when it has no more.
      const stack = held.sort(compareLegacyWorldObjectOrder).find((obj) => (Number(obj.type) & 0x3ff) === blow.ammunitionUsed);
      if (stack) {
        const left = (Number(stack.amount) | 0) - blow.ammunitionTaken;
        if (left > 0) persistObjectAmountRuntime(state, stack, left);
        else deleteWorldObjectRuntime(state, stack);
        inventoryChanged = true;
      }
    }
    if (blow.thrownTo !== undefined && weapon) {
      // One of its kind from the bag if there is one, else the readied weapon itself.
      const thrown = held.find((obj) => (Number(obj.type) & 0x3ff) === weapon.type && coordUseOfStatus(obj.status) !== OBJ_COORD_USE_EQUIP) ?? weapon.obj;
      if (blow.thrownTo && !missileLostAt(blow.thrownTo.x, blow.thrownTo.y, at.z)) {
        dropThrownObject(thrown, blow.thrownTo.x, blow.thrownTo.y, at.z);
      } else {
        deleteWorldObjectRuntime(state, thrown);
      }
      inventoryChanged = true;
    }
    if (blow.weaponBroke && weapon) deleteWorldObjectRuntime(state, weapon.obj);
    let glass = false;
    let struckObjects = false;
    for (const { key, loss } of blow.objects) {
      const struckObject = objectByKey(key);
      if (!struckObject) continue;
      struckObjects = true;
      if (loss.kind === "damaged") persistObjectAmountRuntime(state, struckObject, loss.amount);
      if (loss.kind === "broken") glass = breakWorldObject(struckObject, loss.frame) || glass;
    }
    const fire = blow.fireAt ? layOilFire(blow.fireAt.x, blow.fireAt.y, at.z) : false;
    if (blow.attackerAsleep) progress.stats.npc_status |= U6_NPC_STATUS.ASLEEP;
    const objectsChanged = struckObjects || trap !== null || fire;
    if (inventoryChanged || objectsChanged) refreshWorldObjectIndexes(state);
    if (blow.missile) {
      noteWorldEffect({ kind: "missile", missile: { ...blow.missile, from: { ...blow.missile.from, z: at.z }, to: { ...blow.missile.to, z: at.z } } }, character);
    }
    if (weaponIndex === 0) {
      moveReadyAtMs.set(id, u6MoveReadyAfterStepRuntime(moveReadyAtMs.get(id) ?? 0, nowMs, u6StepPaceMsRuntime(10, progress.stats.dex, MOVE_ROUND_MS)));
    }
    const nextWeapon = weaponIndex + 1 < weapons.length ? weaponIndex + 1 : null;
    if (nextWeapon !== null) attackNextWeapon.set(id, nextWeapon);
    persistState(state);
    sendJson(res, 200, {
      ok: true, text: blow.text,
      next_weapon: nextWeapon,
      inventory_changed: inventoryChanged, karma: progress.karma, exp: progress.stats.exp,
      missile: blow.missile ? { ...blow.missile, z: at.z } : null, missile_at: blow.missileAt,
      explosion: explosionOfTrap(trap, blow.text),
      objects_changed: objectsChanged, glass, trap_sprang: trap !== null, avatar_changed: trap !== null || blow.attackerAsleep === true,
      // __TryHit's SetDirection: the Avatar turns to the mark (a ship's broadside is kept here).
      turned_to: ship ? null : blow.turnedTo ?? null,
      creatures: creaturesSeenFrom(progress.position)
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/intro-state") {
    const character = requireCharacter(user, req.headers["x-vm-character-id"], res);
    if (!character) return;
    sendJson(res, 200, introStatePayloadRuntime({ phase: character.progress?.intro_phase || INTRO_PHASE_POST }));
    return;
  }

  if (req.method === "PUT" && url.pathname === "/api/world/intro-state") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const phaseValidation = validateIntroPhaseRuntime(bodyResult.body, INTRO_PHASE_PRE, INTRO_PHASE_POST);
    if (!phaseValidation.ok) {
      sendError(res, phaseValidation.error.http, phaseValidation.error.code, phaseValidation.error.message);
      return;
    }
    const character = requireCharacter(user, bodyResult.body.character_id || req.headers["x-vm-character-id"], res);
    if (!character) return;
    (character.progress as AvatarProgressRuntime).intro_phase = phaseValidation.phase === INTRO_PHASE_PRE ? INTRO_PHASE_PRE : INTRO_PHASE_POST;
    persistState(state);
    sendJson(res, 200, introStateSavedPayloadRuntime({ phase: character.progress?.intro_phase }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/presence") {
    const presenceCount = state.presence.length;
    prunePresence(state);
    if (state.presence.length !== presenceCount) persistState(state);
    sendJson(res, 200, presenceListPayloadRuntime(state.presence));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/objects") {
    if (expireDueWorldObjectLifecycles(state)) {
      persistState(state);
    }
    const runtimeContract = runtimeContractFromHeadersRuntime(req.headers);
    const query = worldObjectsQueryRuntime(url);
    const queryableWorldObjects = state.worldObjects.active.filter(
      (obj) => coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ
    );
    const selection = selectWorldObjectsViaSimCore({
      objects: queryableWorldObjects,
      tileFlags: state.worldObjects.tileFlags,
      hasX: query.hasX,
      x: query.x,
      hasY: query.hasY,
      y: query.y,
      hasZ: query.hasZ,
      z: query.z,
      radius: query.radius,
      projection: query.projection,
      limit: query.limit
    });
    if (!selection.ok) {
      sendError(res, 500, "world_query_bridge_failed", String(selection.message || "world query bridge failed"));
      return;
    }
    const byKey = new Map<string, WorldObject>();
    for (const obj of queryableWorldObjects) {
      const key = String(obj.object_key || "");
      if (key) byKey.set(key, obj);
    }
    const selected = selection.keys
      .map((k: unknown) => byKey.get(String(k)))
      .filter((obj: WorldObject | undefined): obj is WorldObject => !!obj);
    const diagResult = analyzeContainmentChainsBatchViaSimCore(state.worldObjects.active, selected);
    if (!diagResult.ok) {
      sendError(res, 500, "assoc_batch_bridge_failed", String(diagResult.message || "assoc-chain batch bridge failed"));
      return;
    }
    const out = selected.map((obj: WorldObject) => {
      const diag = diagResult.byKey.get(String(obj.object_key || "")) || {
        assoc_chain: [],
        root_anchor_key: "",
        blocked_by: "invalid-object"
      };
      if (query.includeFootprint) {
        return {
          ...obj,
          footprint: objectFootprintCells(obj, state.worldObjects.tileFlags),
          assoc_chain: diag.assoc_chain,
          root_anchor_key: diag.root_anchor_key,
          blocked_by: diag.blocked_by
        };
      }
      return {
        ...obj,
        assoc_chain: diag.assoc_chain,
        root_anchor_key: diag.root_anchor_key,
        blocked_by: diag.blocked_by
      };
    });
    sendJson(res, 200, {
      meta: worldObjectMeta(state),
      query: query.responseQuery,
      runtime_contract: runtimeContract,
      objects: out
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/objects/interact") {
    if (expireDueWorldObjectLifecycles(state)) {
      persistState(state);
    }
    const runtimeContract = runtimeContractFromHeadersRuntime(req.headers);
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const verb = normalizeWorldRouteInteractionVerbRuntime(body && body.verb);
    if (!verb) {
      sendError(res, 400, "bad_verb", `verb must be one of: ${worldObjectInteractionVerbListRuntime()}, talk`);
      return;
    }
    const targetKey = String(body && body.target_key || "").trim();
    const containerKey = String(body && body.container_key || "").trim();
    const bodyActorId = String(body && body.actor_id || "").trim();
    if (!bodyActorId && !body.character_id) { sendError(res, 400, "bad_actor_id", "actor_id is required"); return; }
    const character = requireCharacter(user, bodyActorId || body.character_id, res);
    if (!character) return;
    const actorId = String(character.character_id);
    const progress = character.progress as AvatarProgressRuntime;
    const npcId = Number(body && body.npc_id) | 0;
    const dropX = Number.isFinite(Number(body && body.drop_x)) ? (Number(body.drop_x) | 0) : null;
    const dropY = Number.isFinite(Number(body && body.drop_y)) ? (Number(body.drop_y) | 0) : null;
    const dropZ = Number.isFinite(Number(body && body.drop_z)) ? (Number(body.drop_z) | 0) : null;
    const receipt = beginTurnReceipt(res, character, body.request_id, {
      verb, actorId, targetKey, containerKey, npcId, dropX, dropY, dropZ, ...(body.quantity !== undefined ? { quantity: body.quantity } : {})
    });
    if (!receipt) return;
    const commitInteraction = (payload: Record<string, unknown>) => {
      receipt.commit(payload);
      persistState(state);
      sendJson(res, 200, payload);
    };
    if (verb === "talk") {
      const creature = creatures.creatures.find((c) => c.id === npcId) ?? null;
      const refusal = creature ? u6CreatureTalkRefusalRuntime(creature) : null;
      if (refusal) {
        commitInteraction({ ok: true, verb, lines: refusal, runtime_contract: runtimeContract });
        return;
      }
      const start = startAuthoritativeConversation(creatureTalkState(characterConversationState(character, receipt.requestId), creature), {
        ownerId: actorId,
        npcId,
        actorPos: progress.position,
        playerName: String(character.name || "Avatar")
      });
      if (!start.ok) {
        sendError(res, Number(start.http) || 409, String(start.code || "talk_failed"), String(start.message || "talk failed"));
        return;
      }
      commitInteraction({
        ok: true,
        verb,
        conversation_session: start.payload,
        runtime_contract: runtimeContract
      });
      return;
    }
    if (!actorId) {
      sendError(res, 400, "bad_actor_id", "actor_id is required for world object interaction");
      return;
    }
    const target = findActiveObjectByKey(state, targetKey);
    if (!target) {
      sendError(res, 404, "object_not_found", "target_key not found");
      return;
    }


    const actorPos = progress.position;
    const dropPos = {
      x: dropX === null ? actorPos.x : dropX,
      y: dropY === null ? actorPos.y : dropY,
      z: dropZ === null ? actorPos.z : dropZ
    };

    const container = containerKey ? findActiveObjectByKey(state, containerKey) : null;
    // The game loop refuses Get, Drop and Move aboard; readying, and moving within the inventory, go on.
    const aboardVerb = verb === "take" ? "get" : verb === "drop" ? "drop"
      : verb === "put" && [target, container].some((obj) => obj && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ) ? "move" : "";
    if (u6VerbRefusedAboardRuntime(aboardVerb, progress.vehicle)) {
      sendError(res, 409, "not_while_aboard_ship", U6_NOT_ABOARD_SHIP); return;
    }
    if (verb === "put" && !container) {
      sendError(res, 404, "container_not_found", "container_key not found");
      return;
    }
    if (verb === "take" && !canTakeWorldObject(target, state.worldObjects.typeWeights)) {
      sendError(res, 409, "object_not_takeable", "target object is not portable");
      return;
    }
    if ((verb === "drop" || verb === "put" || verb === "equip")
      && (
        normalizeWorldObjectHolderKindRuntime(target.holder_kind) !== "npc"
        || String(target.holder_id || "") !== actorId
        || (coordUseOfStatus(target.status) !== OBJ_COORD_USE_INVEN && coordUseOfStatus(target.status) !== OBJ_COORD_USE_EQUIP)
      )
    ) {
      sendError(res, 409, "object_not_held", "target object is not held by actor");
      return;
    }
    // The legacy `equip` verb keeps C_155D_144B's rules; a torch, split off its stack, readies only through /objects/ready.
    if (verb === "equip" && coordUseOfStatus(target.status) !== OBJ_COORD_USE_EQUIP) {
      const plan = readyPlanFor(target, character);
      if (!plan.ok || plan.splitTorch) {
        sendError(res, 409, "ready_refused", plan.ok ? "Ready a torch with /api/world/objects/ready" : (plan.text || "Not readied"));
        return;
      }
    }
    // C_155D_1666: the amulet of submission cannot come off, so it cannot be dropped or put away either.
    if ((verb === "drop" || verb === "put") && coordUseOfStatus(target.status) === OBJ_COORD_USE_EQUIP
      && (Number(target.type) & 0x3ff) === U6_OBJ_AMULET_OF_SUBMISSION) {
      sendError(res, 409, "object_stuck", "Magical energy prevents you from removing the amulet.");
      return;
    }
    // C_155D_1666: a readied lit torch burns out instead of being dropped.
    if (verb === "drop" && coordUseOfStatus(target.status) === OBJ_COORD_USE_EQUIP
      && (Number(target.type) & 0x3ff) === U6_OBJ_TORCH && (Number(target.frame) & 0x3f) === 1) {
      deleteWorldObjectRuntime(state, target);
      refreshWorldObjectIndexes(state);
      commitInteraction({ ok: true, verb, burned_out: true, message_text: "A torch burned out.", target: { ...target }, inventory_changed: true });
      return;
    }
    // C_27A1_13BE: "How many?" of a counted stack; all of it moves when the answer is the whole count.
    let splitQuantity: number | null = null;
    if (verb === "drop" && body.quantity !== undefined) {
      const count = u6DropHowManyCountRuntime(target);
      const quantity = Number(body.quantity);
      if (count === null || !Number.isInteger(quantity) || quantity < 1 || quantity > count) {
        sendError(res, 400, "bad_quantity", count === null ? "This object is not dropped by count" : `quantity must be 1 to ${count}`);
        return;
      }
      if (quantity < count) splitQuantity = quantity;
    }
    // C_27A1_14DA: a cell takes a drop when it can be walked into, holds a surface, or an open container is on top.
    const dropCell = verb === "drop" ? dropCellAt(dropPos.x | 0, dropPos.y | 0, dropPos.z | 0) : null;
    if (verb === "drop" && dropCell) {
      const dropValidation = validateWorldObjectDropPositionRuntime({
        actorPos,
        dropPos,
        canStepInto: (step: { to_x: number; to_y: number; to_z: number }) => canNpcStepInto(state, step)
          || dropCell.surface || u6DropsIntoContainerRuntime(dropCell.top, target.type)
      });
      if (!dropValidation.ok) {
        const error = dropValidation.error;
        sendError(res, Number(error?.http) || 409, String(error?.code || "drop_invalid"), String(error?.message || "drop target is invalid"));
        return;
      }
    }

    const targetChainResult = analyzeContainmentChainViaSimCore(state.worldObjects.active, target);
    if (!targetChainResult.ok) {
      sendError(res, 500, "assoc_bridge_failed", String(targetChainResult.message || "assoc-chain bridge failed"));
      return;
    }
    const targetChain = targetChainResult.value;
    let containerCycle = false;
    let containerChain = null;
    let explicitSelfContainerCycle = false;
    if (verb === "put" && container) {
      explicitSelfContainerCycle = String(container.object_key || "") === String(target.object_key || "");
      const containerChainResult = analyzeContainmentChainViaSimCore(state.worldObjects.active, container);
      if (!containerChainResult.ok) {
        sendError(res, 500, "assoc_bridge_failed", String(containerChainResult.message || "assoc-chain bridge failed"));
        return;
      }
      containerChain = containerChainResult.value;
      const root = findActiveObjectByKey(state, containerChain.root_anchor_key) || container;
      if (!containerChain.chain_accessible && String(root.holder_id || "") !== actorId) {
        sendError(res, 409, "interaction_container_blocked", "Container is not accessible to this character"); return;
      }
      containerCycle = explicitSelfContainerCycle || (containerChain.assoc_chain || []).includes(String(target.object_key || ""));
    }

    // Dropping or putting away a readied object takes it off first (C_155D_16E7); equip readies it (C_155D_144B).
    const heldCoordUse = heldByCharacter(target, actorId) ? coordUseOfStatus(target.status) : null;
    const wornChange = (verb === "drop" || verb === "put") && heldCoordUse === OBJ_COORD_USE_EQUIP ? false
      : verb === "equip" && heldCoordUse === OBJ_COORD_USE_INVEN ? true : null;
    const containerAnchor = container && containerChain ? (findActiveObjectByKey(state, containerChain.root_anchor_key) || container) : container;
    const applied = applyCanonicalWorldInteractionCommand({
      verb,
      target,
      container,
      actorId,
      actorPos: verb === "drop" ? dropPos : actorPos,
      rangeAnchor: verb === "take" ? (findActiveObjectByKey(state, targetChain.root_anchor_key) || target)
        : (verb === "put" && containerAnchor && coordUseOfStatus(containerAnchor.status) === OBJ_COORD_USE_LOCXYZ ? containerAnchor : null),
      chainAccessible: targetChain.chain_accessible,
      containerCycle
    });
    if (!applied.ok) {
      if (applied.code === "interaction_container_blocked") {
        sendJson(res, 409, {
          error: {
            code: "interaction_container_blocked",
            message: String(applied.message || "contained object chain is not accessible"),
            blocked_by: String(targetChain.blocked_by || "")
          }
        });
        return;
      }
      if (applied.code === "interaction_container_cycle") {
        sendJson(res, 409, {
          error: {
            code: "interaction_container_cycle",
            message: String(applied.message || "cannot create containment cycle"),
            blocked_by: explicitSelfContainerCycle ? "" : String(containerChain?.blocked_by || "")
          }
        });
        return;
      }
      sendError(res, Number(applied.http) || 409, applied.code, String(applied.message || "interaction failed"));
      return;
    }
    if (wornChange !== null) applyWornMagicEffect(target, character, wornChange);
    const landing = verb === "drop" && dropCell ? u6DropLandingRuntime({
      type: target.type, counted: u6QuanTypeRuntime(target.type) !== 0,
      actor: { x: Number(actorPos.x) | 0, y: Number(actorPos.y) | 0 }, drop: { x: dropPos.x | 0, y: dropPos.y | 0 },
      top: dropCell.top, surface: dropCell.surface
    }) : null;
    if (landing?.kind === "broke" && landing.action !== "frame") {
      // TakeObj of the count thrown, or DeleteObj: nothing lands.
      if (splitQuantity !== null) {
        persistObjectAmountRuntime(state, target, u6SplitStackAmountsRuntime(target.type, target.amount, splitQuantity).remaining);
      } else {
        deleteWorldObjectRuntime(state, target);
      }
      refreshWorldObjectIndexes(state);
      commitInteraction({
        ok: true, verb, broke: true, message_text: "It broke!", lines: landing.lines,
        target: { ...target }, removed: splitQuantity === null ? [String(target.object_key)] : [], inventory_changed: true
      });
      return;
    }
    if (landing?.kind === "broke" && landing.frame !== undefined) {
      applied.patch = { ...(applied.patch || {}), frame: landing.frame } as typeof applied.patch;
    }
    if (landing?.kind === "container" && dropCell?.top) {
      // InsertObj(obj, container, CONTAINED), or GiveObj of the count dropped.
      const into = dropCell.top;
      applied.patch = {
        ...(applied.patch || {}),
        status: ((Number(applied.patch?.status ?? target.status) & ~0x18) | OBJ_COORD_USE_CONTAINED) & 0xff,
        holder_kind: "object", holder_id: String(into.object_key || ""), holder_key: String(into.object_key || ""),
        x: Number(into.x) | 0, y: Number(into.y) | 0, z: Number(into.z) | 0
      };
    }

    let responseTarget = target;
    let sourceTarget = null;
    let respawn = null;
    const baselineTakeCreatesClone = verb === "take" && isBaselineWorldObject(target);
    if (baselineTakeCreatesClone) {
      const takeClone = applyBaselineTakeCloneRuntime(state, target, actorId, applied.patch || {}, requestTimeMs());
      sourceTarget = takeClone.source;
      responseTarget = takeClone.clone;
      respawn = takeClone.respawn;
    } else if (splitQuantity !== null) {
      // TakeObj of the count dropped, and an AddObj of it where it lands.
      const amounts = u6SplitStackAmountsRuntime(target.type, target.amount, splitQuantity);
      const part = splitStackRuntime(state, target, {
        droppedAmount: amounts.dropped, remainingAmount: amounts.remaining, objectKey: `drop:${actorId}:${nodeCrypto.randomUUID()}`
      });
      Object.assign(part, applied.patch || {});
      applySpawnedObjectLifecycleForInteractionRuntime(part, verb as WorldObjectInteractionVerb, requestTimeMs());
      persistPatchedObject(state, part);
      responseTarget = part;
    } else {
      Object.assign(target, applied.patch || {});
      applySpawnedObjectLifecycleForInteractionRuntime(target, verb as WorldObjectInteractionVerb, requestTimeMs());
      persistPatchedObject(state, target);
    }
    const event = recordWorldInteractionEventRuntime(state, {
      verb,
      actor_id: actorId,
      target_key: String(sourceTarget?.object_key || responseTarget.object_key || ""),
      container_key: String(container?.object_key || ""),
      status: Number(responseTarget.status) & 0xff,
      x: Number(responseTarget.x) | 0,
      y: Number(responseTarget.y) | 0,
      z: Number(responseTarget.z) | 0,
      holder_kind: normalizeWorldObjectHolderKindRuntime(responseTarget.holder_kind),
      holder_id: String(responseTarget.holder_id || ""),
      holder_key: String(responseTarget.holder_key || ""),
      runtime_profile: runtimeContract.profile,
      runtime_extensions: runtimeContract.extensions
    });

    state.worldObjects.active.sort(compareLegacyWorldObjectOrder);
    refreshWorldObjectIndexes(state);
    // C_27A1_18F5: a moonstone taken up is no longer buried (D_2C74).
    if (verb === "take" && (Number(responseTarget.type) & 0x3ff) === U6_OBJ_MOONSTONE) {
      state.worldClock.moonstones[Number(responseTarget.frame) & 7] = { x: 0, y: 0, z: 0 };
    }
    // C_27A1_14DA: the balloon taken into the pack folds up (SetType OBJ_1A4).
    if (verb === "take" && (Number(responseTarget.type) & 0x3ff) === U6_OBJ_INFLATED_BALLOON) {
      persistObjectTypeRuntime(state, responseTarget, U6_OBJ_BALLOON, worldBaseTiles());
    }
    const theft = verb === "take" ? takeMayBeTheft(responseTarget, character) : null;
    // What the party drops or puts away is its own to take again (C_27A1_14DA's SetOkToGet).
    if (verb === "drop" || verb === "put") {
      for (const obj of objectAndContents(responseTarget)) {
        obj.status = (Number(obj.status) | U6_OBJ_STATUS_OWNED) & 0xff;
        persistPatchedObject(state, obj);
      }
    }
    commitInteraction({
      ok: true,
      verb,
      target: worldObjectInteractionPayload(responseTarget, {
        assocChain: targetChain.assoc_chain,
        blockedBy: targetChain.blocked_by,
        rootAnchorKey: targetChain.root_anchor_key,
        sourceObject: sourceTarget
      }),
      inventory_item: baselineTakeCreatesClone ? worldObjectTakeInventoryPayload(responseTarget, sourceTarget) : null,
      respawn,
      theft,
      interaction_checkpoint: {
        seq: Number(state.worldInteractionLog?.seq || event.seq || 0) >>> 0,
        hash: String(state.worldInteractionLog?.checkpoint_hash || "")
      },
      runtime_contract: runtimeContract,
      meta: worldObjectMeta(state)
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/inventory") {
    if (expireDueWorldObjectLifecycles(state)) {
      persistState(state);
    }
    const character = requireCharacter(user, url.searchParams.get("actor_id"), res);
    if (!character) return;
    const actorId = String(character.character_id);
    const objects = state.worldObjects.active
      .filter((obj) => (
        (coordUseOfStatus(obj.status) === OBJ_COORD_USE_INVEN || coordUseOfStatus(obj.status) === OBJ_COORD_USE_EQUIP)
        && normalizeWorldObjectHolderKindRuntime(obj.holder_kind) === "npc"
        && String(obj.holder_id || "") === actorId
      ))
      .sort(compareLegacyWorldObjectOrder)
      .map((obj) => worldObjectInventoryPayload(obj));
    sendJson(res, 200, {
      ok: true,
      actor_id: actorId,
      objects,
      meta: {
        inventory_count: objects.length >>> 0,
        ...worldObjectMeta(state)
      }
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/objects/reset") {
    reloadWorldObjectBaseline(state);
    persistState(state);
    sendJson(res, 200, worldObjectBaselineMutationResponseRuntime({
      at: nowIso(),
      kind: "reset",
      meta: worldObjectMeta(state),
      worldInteractionLog: state.worldInteractionLog
    }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/conversation/respond") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const session = state.conversationSessions[String(body.session_id || "")];
    activeConversationSessionId = String(body.session_id || "");
    const requestId = String(body.request_id || "").trim();
    if (requestId && !/^[a-zA-Z0-9:_-]{8,180}$/.test(requestId)) { sendError(res, 400, "bad_request_id", "Invalid conversation request ID"); return; }
    const cachedCharacter = state.characters.find(c => c.user_id === user.user_id && c.progress && Object.hasOwn(c.progress.conversation_replies, requestId));
    const character = requireCharacter(user, session?.ownerId || cachedCharacter?.character_id, res);
    if (!character) return;
    const progress = character.progress as AvatarProgressRuntime;
    const cached = Object.hasOwn(progress.conversation_replies, requestId) ? progress.conversation_replies[requestId] : null;
    if (cached) {
      if (cached.session_id !== String(body.session_id || "") || cached.typed !== String(body.typed || "")) {
        sendError(res, 409, "request_id_conflict", "Request ID was already used for a different response"); return;
      }
      sendJson(res, 200, cached.payload); return;
    }
    body.request_id ||= nodeCrypto.randomUUID();
    const replied = replyAuthoritativeConversation(characterConversationState(character, String(body.request_id)), {
      ownerId: String(character.character_id),
      sessionId: String(body && body.session_id || ""),
      typed: String(body && body.typed || "")
    });
    if (!replied.ok) {
      sendError(res, Number(replied.http) || 404, String(replied.code || "conversation_failed"), String(replied.message || "conversation failed"));
      return;
    }
    if (requestId) rememberReceiptRuntime(progress.conversation_replies, requestId, { session_id: String(body.session_id || ""), typed: String(body.typed || ""), payload: replied.payload });
    persistState(state);
    sendJson(res, 200, replied.payload);
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/world/objects/reload-baseline") {
    reloadWorldObjectBaseline(state);
    persistState(state);
    sendJson(res, 200, worldObjectBaselineMutationResponseRuntime({
      at: nowIso(),
      kind: "reload",
      meta: worldObjectMeta(state),
      worldInteractionLog: state.worldInteractionLog
    }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/world/snapshot") {
    sendJson(res, 200, worldSnapshotReadPayloadRuntime(state.worldSnapshot));
    return;
  }

  if (req.method === "PUT" && url.pathname === "/api/world/snapshot") {
    const bodyResult = await readBodyOrBadJson(req, res);
    if (!bodyResult.ok) {
      return;
    }
    const body = bodyResult.body;
    const saved = snapshotSaveRuntime({ body, nowIso: nowIso() });
    if (!saved) {
      sendError(res, 400, "bad_snapshot", "snapshot_base64 is required");
      return;
    }
    state.worldSnapshot = saved;
    persistState(state);
    sendJson(res, 200, worldSnapshotSavedPayloadRuntime(state.worldSnapshot));
    return;
  }

  const characterId = characterSnapshotRouteIdRuntime(url.pathname);
  if (characterId) {
    const character = state.characters.find((c) => c.character_id === characterId && c.user_id === user.user_id);
    if (!character) {
      sendError(res, 404, "character_not_found", "character not found");
      return;
    }

    if (req.method === "GET") {
      const sanitizedSnapshotBase64 = character.snapshot_base64
        ? sanitizeSnapshotInventoryBase64(String(character.snapshot_base64))
        : character.snapshot_base64;
      if (sanitizedSnapshotBase64 !== character.snapshot_base64) {
        const snapshotMeta = character.snapshot_meta && typeof character.snapshot_meta === "object"
          ? character.snapshot_meta as Record<string, unknown>
          : {};
        character.snapshot_base64 = sanitizedSnapshotBase64;
        character.snapshot_meta = {
          schema_version: Number(snapshotMeta.schema_version) || 1,
          sim_core_version: String(snapshotMeta.sim_core_version || "unknown"),
          saved_tick: Number(snapshotMeta.saved_tick) || 0,
          snapshot_hash: computeSnapshotHashRuntime(sanitizedSnapshotBase64)
        };
        character.updated_at = nowIso();
        persistState(state);
      }
      sendJson(res, 200, characterSnapshotPayloadRuntime(character, sanitizedSnapshotBase64));
      return;
    }

    if (req.method === "PUT") {
      const bodyResult = await readBodyOrBadJson(req, res);
      if (!bodyResult.ok) {
        return;
      }
      const body = bodyResult.body;
      const saved = snapshotSaveRuntime({
        body,
        nowIso: nowIso(),
        sanitizeSnapshotBase64: sanitizeSnapshotInventoryBase64
      });
      if (!saved) {
        sendError(res, 400, "bad_snapshot", "snapshot_base64 is required");
        return;
      }
      character.snapshot_base64 = saved.snapshot_base64;
      character.snapshot_meta = saved.snapshot_meta;
      character.updated_at = saved.updated_at;
      persistState(state);
      sendJson(res, 200, characterSnapshotPayloadRuntime(character));
      return;
    }
  }

  sendError(res, 404, "not_found", "route not found");
}

// One ordered mutation stream. Bodies are buffered before a request joins it, so a client that
// sends its body slowly delays only itself.
let requestTail = Promise.resolve();
const bufferedRequestBodies = new WeakMap<IncomingMessage, BufferedRequestBodyRuntime>();
/** Work a handler hands off to run after its committed request leaves the queue (e.g. email I/O). */
let afterRequestQueueTask: (() => Promise<void>) | null = null;

function runAfterRequestQueue(task: () => Promise<void>): void {
  afterRequestQueueTask = task;
}

/** The conversation session a request is stepping, so a failed step can drop only that session. */
let activeConversationSessionId: string | null = null;

/**
 * Restores the last committed state after a failed request. Conversation sessions are not
 * persisted, so every other player's open conversation is kept; only the session the failed
 * request may have half-stepped is closed.
 */
function rollbackFailedRequest(): void {
  const sessions = state.conversationSessions;
  Object.assign(state, loadState());
  if (activeConversationSessionId) delete sessions[activeConversationSessionId];
  state.conversationSessions = sessions;
}
const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
  void bufferRequestBodyRuntime(req, MAX_BODY).then((buffered) => {
    bufferedRequestBodies.set(req, buffered);
    enqueueRequest(req, res);
  });
});

function enqueueRequest(req: IncomingMessage, res: ServerResponse): void {
  requestTail = requestTail.then(async () => {
    activeRequestNowMs = Date.now();
    activeCommand = req.url?.includes("/api/world/") ? { method: req.method || "GET", route: req.url || "", now_ms: activeRequestNowMs } : null;
    try {
      await handleRequest(req, res);
      const afterQueue = afterRequestQueueTask;
      if (afterQueue) void afterQueue().catch((error: unknown) => {
        process.stderr.write(`${errorMessage(error)}\n`);
        if (!res.headersSent) sendError(res, 500, "deferred_task_failed", "Request completed but its follow-up failed");
      });
    } catch (error) {
      rollbackFailedRequest();
      if (!res.headersSent) sendError(res, 500, "state_commit_failed", "Request failed; committed state was restored");
      else res.end();
      process.stderr.write(`${errorMessage(error)}\n`);
    } finally {
      activeCommand = null;
      activeRequestNowMs = null;
      activeConversationSessionId = null;
      afterRequestQueueTask = null;
    }
  }).catch((error: unknown) => {
    // A failed rollback must not leave the queue rejected, which would stall every later request.
    process.stderr.write(`request queue recovery failed: ${errorMessage(error)}\n`);
    if (!res.writableEnded) res.destroy();
  });
}

server.listen(PORT, HOST, () => {
  const addr = server.address();
  const outPort = addr && typeof addr === "object" ? addr.port : PORT;
  process.stdout.write(`virtuemachine-net listening on ${HOST}:${outPort}\n`);
});
