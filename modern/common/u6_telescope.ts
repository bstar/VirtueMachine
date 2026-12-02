/**
 * The telescope (C_27A1_5A97). The view moves to the telescope and asks
 * "Direction-". Any key but a direction prints "nowhere.". A direction prints
 * its name; then the view, seeing everything (D_05E8), moves a tile at a time
 * that way, at most 41 times, stopping once it reaches a map tile of TIL_0FC
 * or above. Then it returns to the user, and "Done" follows a blank line.
 */

import { U6_DIRECTION_STEPS } from "./u6_direction.ts";

/** OBJ_09A. */
export const U6_OBJ_TELESCOPE = 0x09a;
export const U6_TELESCOPE_PROMPT_TEXT = "Direction-";
/** D_0DDC[7]. */
export const U6_TELESCOPE_DONE_TEXT = "Done";
/** si = 40, counted down to -1. */
const TELESCOPE_MAX_STEPS = 41;
/** TIL_0FC: the view stops on a tile from here up. */
const TELESCOPE_STOP_TILE = 0x0fc;

export type U6PlaceXYRuntime = { x: number; y: number };

/** The view's centres after each step from `from` in direction `dir` (AdvanceDir). */
export function u6TelescopePathRuntime(from: U6PlaceXYRuntime, dir: number, tileAt: (x: number, y: number) => number): U6PlaceXYRuntime[] {
  const [dx, dy] = U6_DIRECTION_STEPS[dir & 7];
  const path: U6PlaceXYRuntime[] = [];
  let { x, y } = from;
  let tile = 0;
  while (path.length < TELESCOPE_MAX_STEPS && tile < TELESCOPE_STOP_TILE) {
    x += dx;
    y += dy;
    path.push({ x, y });
    tile = tileAt(x, y);
  }
  return path;
}
