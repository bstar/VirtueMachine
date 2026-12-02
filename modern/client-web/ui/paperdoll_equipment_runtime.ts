import {
  coordUseOfStatus,
  OBJ_COORD_USE_EQUIP,
  OBJ_COORD_USE_LOCXYZ
} from "../../common/u6_object_constants.ts";
import { u6EquipmentLayoutRuntime, u6EquipSlotForTileRuntime } from "../../common/u6_equipment.ts";

export const LEGACY_PAPERDOLL_SLOT_KEYS = Object.freeze([
  "head",
  "neck",
  "right_hand",
  "right_finger",
  "chest",
  "left_hand",
  "left_finger",
  "feet"
]);

export type LegacyEquipProjectionRowRuntime = {
  tileId: number;
  object_key: string;
};

export type LegacyEquipResolutionCandidateRuntime = {
  slot_hint: number;
  tile_id: number;
  object_key: string;
};

export type LegacyEquipResolutionPlacedRuntime = {
  slot: number;
  slot_key: string;
  slot_hint: number;
  object_key: string;
  tile_hex: string;
};

export type LegacyEquipResolutionDroppedRuntime = {
  slot_hint: number;
  object_key: string;
  tile_hex: string;
  reason: "slot_unmapped" | "slot_occupied";
};

type LegacyEquipOccupiedEntryRuntime = {
  slot_hint: number;
  tile_id: number;
  object_key: string;
};

export type LegacyEquipmentActorRuntime = {
  id?: number;
  type?: number;
  x?: number;
  y?: number;
  z?: number;
};

export type LegacyEquipmentAssocRowRuntime = {
  assocIndex?: number;
  assocObj?: LegacyEquipmentAssocRowRuntime | null;
  coordUse?: number;
  index?: number;
  legacyOrder?: number | null;
  order?: number;
  sourceArea?: number;
  tileId?: number;
  type?: number;
  x?: number;
  y?: number;
  z?: number;
};

function rootAssocOwnerRuntime(row: LegacyEquipmentAssocRowRuntime): LegacyEquipmentAssocRowRuntime | null {
  let cur: LegacyEquipmentAssocRowRuntime | null | undefined = row;
  const seen = new Set<string>();
  for (let i = 0; i < 64; i += 1) {
    if (!cur || typeof cur !== "object") {
      return null;
    }
    if ((Number(cur.coordUse) | 0) === OBJ_COORD_USE_LOCXYZ) {
      return cur;
    }
    const key = String(cur.index);
    if (seen.has(key)) {
      return null;
    }
    seen.add(key);
    cur = cur.assocObj || null;
  }
  return null;
}

function legacyEquipmentOwnerMatchesActorRuntime(
  owner: LegacyEquipmentAssocRowRuntime | null,
  actor: Required<LegacyEquipmentActorRuntime>
): boolean {
  return !!owner
    && ((Number(owner.coordUse) | 0) === OBJ_COORD_USE_LOCXYZ)
    && ((Number(owner.x) | 0) === actor.x)
    && ((Number(owner.y) | 0) === actor.y)
    && ((Number(owner.z) | 0) === actor.z)
    && ((Number(owner.type) & 0x03ff) === actor.type);
}

export function selectLegacyEquipmentAssocRowsRuntime(args: {
  actor: LegacyEquipmentActorRuntime | null | undefined;
  rows: unknown;
  useObjblkOwnerFallback?: boolean;
}): LegacyEquipmentAssocRowRuntime[] {
  const rawActor = args.actor;
  if (!rawActor) {
    return [];
  }
  const actor: Required<LegacyEquipmentActorRuntime> = {
    id: Number(rawActor.id) | 0,
    type: Number(rawActor.type) & 0x03ff,
    x: Number(rawActor.x) | 0,
    y: Number(rawActor.y) | 0,
    z: Number(rawActor.z) | 0
  };
  return (Array.isArray(args.rows) ? args.rows : [])
    .filter((row): row is LegacyEquipmentAssocRowRuntime => {
      if (!row || typeof row !== "object" || (Number(row.coordUse) | 0) !== OBJ_COORD_USE_EQUIP) {
        return false;
      }
      const byIndex = ((Number(row.assocIndex) | 0) === actor.id);
      const byAssocObj = !!args.useObjblkOwnerFallback
        && legacyEquipmentOwnerMatchesActorRuntime(rootAssocOwnerRuntime(row), actor);
      if (!byIndex && !byAssocObj) {
        return false;
      }
      const type = Number(row.type) & 0x03ff;
      if (type === 0x150 || type === 0x151) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const ao = Number((a.legacyOrder != null) ? a.legacyOrder : a.order) | 0;
      const bo = Number((b.legacyOrder != null) ? b.legacyOrder : b.order) | 0;
      if (ao !== bo) return ao - bo;
      return (Number(a.index) | 0) - (Number(b.index) | 0);
    });
}

/** STAT_GetEquipSlot: a slot, 8 (SLOT_2HND) or 9 (SLOT_RING), or -1. */
export function legacyEquipSlotForTileRuntime(tileId: number): number {
  return u6EquipSlotForTileRuntime(tileId);
}

function resolveLegacySlotHintRuntime(
  slotHint: number,
  occupied: Array<LegacyEquipOccupiedEntryRuntime | null>
): number {
  let slot = Number(slotHint) | 0;
  if (slot === 8) { /* SLOT_2HND */
    if (occupied[2]) {
      slot = occupied[5] ? -1 : 5;
    } else {
      slot = 2;
    }
  } else if (slot === 2 && occupied[2] && !occupied[5]) {
    slot = 5;
  } else if (slot === 5 && occupied[5] && !occupied[2]) {
    slot = 2;
  } else if (slot === 9) { /* SLOT_RING */
    slot = occupied[3] ? 6 : 3;
  }
  return slot;
}

export function resolveLegacyEquipmentCandidatesRuntime(
  candidates: LegacyEquipResolutionCandidateRuntime[]
): {
  placed: LegacyEquipResolutionPlacedRuntime[];
  dropped: LegacyEquipResolutionDroppedRuntime[];
  slot_occupancy: Array<LegacyEquipResolutionPlacedRuntime | null>;
} {
  const occupied: Array<LegacyEquipOccupiedEntryRuntime | null> = new Array(8).fill(null);
  const dropped: LegacyEquipResolutionDroppedRuntime[] = [];

  for (const candidate of (Array.isArray(candidates) ? candidates : [])) {
    const slotHint = Number(candidate?.slot_hint) | 0;
    const tileId = Number(candidate?.tile_id) & 0xffff;
    const objectKey = String(candidate?.object_key || "").trim();
    let slot = resolveLegacySlotHintRuntime(slotHint, occupied);
    if (slot < 0 || slot > 7) {
      dropped.push({
        slot_hint: slotHint,
        object_key: objectKey,
        tile_hex: `0x${tileId.toString(16)}`,
        reason: "slot_unmapped"
      });
      continue;
    }
    if (occupied[slot]) {
      dropped.push({
        slot_hint: slotHint,
        object_key: objectKey,
        tile_hex: `0x${tileId.toString(16)}`,
        reason: "slot_occupied"
      });
      continue;
    }
    occupied[slot] = {
      slot_hint: slotHint,
      tile_id: tileId,
      object_key: objectKey
    };
  }

  const slot_occupancy: Array<LegacyEquipResolutionPlacedRuntime | null> = occupied.map((entry, slot) => {
    if (!entry) {
      return null;
    }
    return {
      slot,
      slot_key: LEGACY_PAPERDOLL_SLOT_KEYS[slot] || `slot_${slot}`,
      slot_hint: entry.slot_hint,
      object_key: entry.object_key,
      tile_hex: `0x${(entry.tile_id & 0xffff).toString(16)}`
    };
  });
  const placed = slot_occupancy.filter(Boolean) as LegacyEquipResolutionPlacedRuntime[];

  return { placed, dropped, slot_occupancy };
}

export function projectLegacyEquipmentSlotsRuntime(
  rows: LegacyEquipProjectionRowRuntime[]
): LegacyEquipResolutionPlacedRuntime[] {
  const candidates: LegacyEquipResolutionCandidateRuntime[] = [];
  for (const row of (Array.isArray(rows) ? rows : [])) {
    const tileId = Number(row?.tileId) & 0xffff;
    const slotHint = legacyEquipSlotForTileRuntime(tileId);
    candidates.push({
      slot_hint: slotHint,
      tile_id: tileId,
      object_key: String(row?.object_key || "")
    });
  }
  const resolution = resolveLegacyEquipmentCandidatesRuntime(candidates);
  return resolution.placed;
}

export function legacyEquipmentSlotsForTalkActorRuntime(args: {
  actor: LegacyEquipmentActorRuntime | null | undefined;
  entityAssocEntries?: unknown;
  objectAssocEntries?: unknown;
}): LegacyEquipResolutionPlacedRuntime[] {
  if (!args.actor) {
    return [];
  }
  let equipRows = selectLegacyEquipmentAssocRowsRuntime({
    actor: args.actor,
    rows: args.entityAssocEntries,
    useObjblkOwnerFallback: false
  });
  if (!equipRows.length) {
    equipRows = selectLegacyEquipmentAssocRowsRuntime({
      actor: args.actor,
      rows: args.objectAssocEntries,
      useObjblkOwnerFallback: true
    });
  }
  if (!equipRows.length) {
    return [];
  }
  return projectLegacyEquipmentSlotsRuntime(equipRows.map((row) => ({
    tileId: Number(row.tileId) & 0xffff,
    object_key: `objblk:${Number(row.sourceArea) | 0}:${Number(row.index) | 0}`
  })));
}

export function buildLegacyEquipmentResolutionRegressionProbesRuntime(): {
  cases: Array<{
    id: string;
    placed_slots: number[];
    dropped_count: number;
    dropped_reasons: string[];
  }>;
} {
  const scenarios: Array<{ id: string; candidates: LegacyEquipResolutionCandidateRuntime[] }> = [
    {
      id: "two_handed_prefers_right",
      candidates: [
        { slot_hint: 8, tile_id: 0x228, object_key: "2h_0" }
      ]
    },
    {
      id: "two_handed_falls_back_left",
      candidates: [
        { slot_hint: 2, tile_id: 0x22a, object_key: "rh_0" },
        { slot_hint: 8, tile_id: 0x228, object_key: "2h_0" }
      ]
    },
    {
      id: "ring_spills_to_left_finger",
      candidates: [
        { slot_hint: 9, tile_id: 0x258, object_key: "ring_0" },
        { slot_hint: 9, tile_id: 0x37d, object_key: "ring_1" }
      ]
    },
    {
      id: "right_hand_spills_left_hand",
      candidates: [
        { slot_hint: 2, tile_id: 0x22a, object_key: "rh_0" },
        { slot_hint: 2, tile_id: 0x220, object_key: "rh_1" }
      ]
    },
    {
      id: "left_hand_spills_right_hand",
      candidates: [
        { slot_hint: 5, tile_id: 0x208, object_key: "lh_0" },
        { slot_hint: 5, tile_id: 0x209, object_key: "lh_1" }
      ]
    },
    {
      id: "ring_and_two_handed_with_overflow_drop",
      candidates: [
        { slot_hint: 9, tile_id: 0x258, object_key: "ring_0" },
        { slot_hint: 9, tile_id: 0x37d, object_key: "ring_1" },
        { slot_hint: 9, tile_id: 0x37e, object_key: "ring_2" },
        { slot_hint: 8, tile_id: 0x228, object_key: "2h_0" },
        { slot_hint: 8, tile_id: 0x229, object_key: "2h_1" },
        { slot_hint: 8, tile_id: 0x231, object_key: "2h_2" }
      ]
    }
  ];

  const cases = scenarios.map((scenario) => {
    const resolution = resolveLegacyEquipmentCandidatesRuntime(scenario.candidates);
    return {
      id: scenario.id,
      placed_slots: resolution.placed.map((p) => p.slot | 0),
      dropped_count: resolution.dropped.length >>> 0,
      dropped_reasons: resolution.dropped.map((d) => d.reason)
    };
  });

  return { cases };
}

/** A paperdoll slot filled from the player's own readied objects. */
export type LegacyPaperdollSlotRuntime = {
  slot: number;
  slot_key: string;
  /** "" for the left hand a two-handed object also fills. */
  object_key: string;
  tile_hex: string;
  /** Party_1Hand: the left hand shows TIL_185 (C_155D_08F4). */
  both_hands?: true;
};

/** The two-hands mark C_155D_08F4 draws in the left hand. */
export const LEGACY_PAPERDOLL_BOTH_HANDS_TILE = 0x185;

/**
 * C_155D_07E0 for the player: the paperdoll slots filled from the readied
 * (coord use EQUIP) objects among `objects`, in inventory order.
 */
export function legacyPaperdollSlotsFromInventoryRuntime(
  objects: ReadonlyArray<{ object_key?: unknown; status?: unknown; tile_id?: unknown }> | null | undefined
): LegacyPaperdollSlotRuntime[] {
  const readied = (objects || []).filter((obj) => coordUseOfStatus(obj?.status) === OBJ_COORD_USE_EQUIP);
  const layout = u6EquipmentLayoutRuntime(readied, (obj) => Number(obj.tile_id) & 0xffff);
  const out: LegacyPaperdollSlotRuntime[] = [];
  layout.forEach((entry, slot) => {
    if (entry === null) {
      return;
    }
    const slotKey = LEGACY_PAPERDOLL_SLOT_KEYS[slot];
    if (entry === "both_hands") {
      out.push({ slot, slot_key: slotKey, object_key: "", tile_hex: `0x${LEGACY_PAPERDOLL_BOTH_HANDS_TILE.toString(16)}`, both_hands: true });
      return;
    }
    out.push({ slot, slot_key: slotKey, object_key: String(entry.object_key || ""), tile_hex: `0x${(Number(entry.tile_id) & 0xffff).toString(16)}` });
  });
  return out;
}
