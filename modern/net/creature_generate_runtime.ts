/**
 * EGG_generate (C_2E2D_0499) for this port's creatures: a creature of the
 * type on the cell, its stats rolled about its class's (mkRandom), then what
 * it carries, its points its dexterity. It is born motionless; an egg
 * settles its mode as it hatches, as `u6EggHatchRuntime` does, and other
 * callers set it.
 */

import { u6CreatureStatsRuntime, u6IsTwoPartAnimalRuntime, U6_TWO_PART_BORN_FRAME, type U6RandRuntime } from "../common/u6_creature.ts";
import { u6CreaturePossessionsRuntime } from "../common/u6_creature_possessions.ts";
import type { CreatureStoreRuntime, ServerCreatureRuntime } from "./creature_runtime.ts";

/** EGG_generate's SetFrame(0x13) for OBJ_16A and the cyclops (OBJ_1A8). */
const BORN_FRAME_13: ReadonlySet<number> = new Set([0x16a, 0x1a8]);

/** The frame EGG_generate gives a creature of the type: a two-part animal's front, 0x13 for OBJ_16A and the cyclops, else AddMonster's 0. */
function bornFrame(type: number): number {
  if (u6IsTwoPartAnimalRuntime(type)) return U6_TWO_PART_BORN_FRAME;
  return BORN_FRAME_13.has(type) ? 0x13 : 0;
}

export function u6EggGenerateRuntime(
  store: Pick<CreatureStoreRuntime, "nextId">, type: number, at: { x: number; y: number; z: number }, eggKey: string, rand: U6RandRuntime
): ServerCreatureRuntime {
  const stats = u6CreatureStatsRuntime(type, rand);
  const possessions = u6CreaturePossessionsRuntime(type, rand);
  return {
    id: store.nextId++, type, frame: bornFrame(type),
    x: at.x, y: at.y, z: at.z, mode: 0, comMode: 0, points: stats.dex, dex: stats.dex,
    alignment: stats.alignment, str: stats.str, int: stats.int, hp: stats.hp, level: stats.level, egg_key: eggKey,
    direction: 0, walking: false, arrest_of: null, possessions
  };
}
