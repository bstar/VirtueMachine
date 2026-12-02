import { isU6InventoryStackableObjectType } from "../common/u6_object_constants.ts";
import type { AvatarProgressRuntime } from "./avatar_runtime.ts";
import type { WorldObject, WorldObjectStateContainer } from "./world_object_types.ts";
import { spawnedWorldObjectDeltaFromObject } from "./world_object_policy.ts";

/** Eligibility is evaluated by the original script using this avatar's flags. */
export function grantNpcItemRuntime(state: WorldObjectStateContainer, progress: AvatarProgressRuntime, args: {
  characterId: string; requestId: string; npcId: number; pc: number;
  owner: number; type: number; quality: number; quantity: number; baseTile?: number;
}): WorldObject {
  if (!args.requestId || !progress.party_members.includes(args.owner) || args.type < 0 || args.type > 65535
      || args.quality < 0 || args.quality > 255 || args.quantity < 1 || args.quantity > (args.type === 88 ? 65535 : 255)) {
    throw new Error("Unsupported or invalid NPC item grant");
  }
  const grantId = `${args.requestId}:${args.npcId}:${args.pc}`;
  const previous = progress.grants[grantId];
  if (previous) {
    const existing = state.worldObjects.active.find(o => o.object_key === previous);
    if (!existing) throw new Error("Previously granted item is missing");
    return existing;
  }
  const type = args.type & 1023;
  const frame = (args.type >>> 10) & 63;
  const template = state.worldObjects.active.find(o => o.type === type);
  const baseTile = args.baseTile ?? (Number(template?.tile_id || 0) - Number(template?.frame || 0));
  const quantities: number[] = [];
  let remaining = args.quantity;
  while (remaining > 0) {
    const amount = type === 88 ? remaining : (isU6InventoryStackableObjectType(type, frame) ? Math.min(144, remaining) : 1);
    quantities.push(amount); remaining -= amount;
  }
  let first: WorldObject | null = null;
  for (let i = 0; i < quantities.length; i++) {
    const object: WorldObject = {
      object_key: `inv:npc-${args.npcId}-${args.type}:${args.characterId}:${grantId}:${i}`,
      source_object_key: `npc-${args.npcId}-${args.type}`,
      source_kind: "spawned", source_area: 0, source_index: 0,
      status: 0x11, type, shape_type: args.type, frame, coord_use: 0x10,
      tile_id: (baseTile + frame) & 0xffff,
      amount: ((args.quality & 255) << 8) | quantities[i],
      x: 0, y: 0, z: 0, holder_kind: "npc", holder_id: args.characterId, holder_key: "",
      despawn_at_ms: 0, dropped_at_ms: 0
    };
    state.worldObjects.active.push(object);
    state.worldObjects.deltas.spawned.push(spawnedWorldObjectDeltaFromObject(object));
    first ??= object;
  }
  if (!first) throw new Error("Empty NPC item grant");
  progress.grants[grantId] = String(first.object_key);
  return first;
}
