/**
 * The storm cloak's static (C_0A33's view redraw while SpellFx[13] is set):
 * 100 points of colour 8 at OSI_rand(8, 167) across and down the view. The
 * cloak sets SpellFx[13] when readied (C_155D_144B) and clears it when taken
 * off (C_155D_16E7) or when it vanishes, so it is drawn while the player's
 * own character wears one. The negate magic spell's use of it is not ported.
 */

import { coordUseOfStatus, OBJ_COORD_USE_EQUIP } from "../../common/u6_object_constants.ts";
import { U6_OBJ_STORM_CLOAK } from "../../common/u6_equipment.ts";

export const STORM_CLOAK_STATIC_DOTS = 100;
export const STORM_CLOAK_STATIC_COLOR = 8;
const STATIC_MIN = 8;
const STATIC_MAX = 167;

/** Whether a readied storm cloak is among the objects. */
export function wearsStormCloakRuntime(objects: ReadonlyArray<{ type?: unknown; status?: unknown }> | null | undefined): boolean {
  return (objects || []).some((obj) =>
    (Number(obj?.type) & 0x3ff) === U6_OBJ_STORM_CLOAK && coordUseOfStatus(obj?.status) === OBJ_COORD_USE_EQUIP);
}

/** One redraw's points, in the 176-pixel view's own pixels; `rand(lo, hi)` is inclusive. */
export function stormCloakStaticRuntime(rand: (lo: number, hi: number) => number): Array<{ x: number; y: number }> {
  const dots: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < STORM_CLOAK_STATIC_DOTS; i += 1) {
    const x = rand(STATIC_MIN, STATIC_MAX);
    dots.push({ x, y: rand(STATIC_MIN, STATIC_MAX) });
  }
  return dots;
}
