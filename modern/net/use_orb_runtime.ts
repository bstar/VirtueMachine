/**
 * The orb of the moons (C_27A1_5789). Lying on the map it is "Not usable".
 * Until its use is learned (TalkFlags[5] bit 5) "You can't figure out how to
 * use it."; otherwise it asks "Where: ". A cell within two of the user opens a
 * red moongate there, "a red moon gate appears.", whose quality says where it
 * leads (`moongate_runtime.ts`): 0, nowhere, beside the user on its row;
 * otherwise the cell's place in the 5x5 square around the user, 1 to 25. The
 * cell must take a walker (C_1E0F_000F, where the Avatar does not count as
 * standing in the way) and hold no `0x12D` or `0x12E`. Anything else, or no
 * cell chosen (Selection -1), is "Failed".
 *
 * Pure: the caller tests the cell and adds the gate.
 */

/** OBJ_057. */
export const U6_OBJ_ORB_OF_THE_MOONS = 0x057;
/** SelectRange: how far the "Where: " cursor reaches. */
export const U6_ORB_SELECT_RANGE = 7;
/** How far from the user a gate may open. */
export const U6_ORB_GATE_REACH = 2;
/** TalkFlags[5] bit 5: the orb's use has been learned. */
export const U6_ORB_TALK_FLAG_INDEX = 5;
export const U6_ORB_TALK_FLAG_BIT = 0x20;
/** Objects on the cell that keep a gate from opening there. */
export const U6_ORB_GATE_REFUSING_TYPES: readonly number[] = [0x12d, 0x12e];

export const U6_ORB_PROMPT_TEXT = "Where: ";
/** D_0DDC[11]. */
export const U6_ORB_NOT_USABLE_TEXT = "Not usable";
export const U6_ORB_UNLEARNED_TEXT = "You can't figure out how to use it.";
export const U6_ORB_GATE_TEXT = "a red moon gate appears.";
/** D_0DDC[1]. */
export const U6_ORB_FAILED_TEXT = "Failed";

export type U6OrbUsePlanRuntime =
  /** A result line after a blank line. */
  | { kind: "text"; text: string }
  /** "Where: ", waiting for a cell. */
  | { kind: "prompt"; text: string }
  /** The cell chosen is not one a gate can open on: the line follows the prompt. */
  | { kind: "failed"; text: string }
  /** Open a red gate of `quality` at x, y on the user's level; the line follows the prompt. */
  | { kind: "gate"; text: string; x: number; y: number; quality: number };

/** The quality of a red gate opened at an offset from the user, both within reach. */
export function u6OrbGateQualityRuntime(dx: number, dy: number): number {
  if (dy === 0 && Math.abs(dx) <= 1) return 0;
  return (dy + 2) * 5 + (dx + 3);
}

export function u6OrbUseRuntime(args: {
  onMap: boolean;
  talkFlag: number;
  user: { x: number; y: number };
  /** The cell chosen; undefined before the prompt, null for none. */
  where: { x: number; y: number } | null | undefined;
  /** C_1E0F_000F for the gate, and no other creature there. */
  takesGate: (x: number, y: number) => boolean;
  /** __SearchTypeAt on the user's level. */
  hasTypeAt: (x: number, y: number, type: number) => boolean;
}): U6OrbUsePlanRuntime {
  if (args.onMap) return { kind: "text", text: U6_ORB_NOT_USABLE_TEXT };
  if (((args.talkFlag | 0) & U6_ORB_TALK_FLAG_BIT) === 0) return { kind: "text", text: U6_ORB_UNLEARNED_TEXT };
  if (args.where === undefined) return { kind: "prompt", text: U6_ORB_PROMPT_TEXT };
  const failed = { kind: "failed", text: U6_ORB_FAILED_TEXT } as const;
  if (!args.where) return failed;
  const { x, y } = args.where;
  const dx = x - args.user.x;
  const dy = y - args.user.y;
  if (Math.abs(dx) > U6_ORB_GATE_REACH || Math.abs(dy) > U6_ORB_GATE_REACH) return failed;
  if (!args.takesGate(x, y) || U6_ORB_GATE_REFUSING_TYPES.some((type) => args.hasTypeAt(x, y, type))) return failed;
  return { kind: "gate", text: U6_ORB_GATE_TEXT, x, y, quality: u6OrbGateQualityRuntime(dx, dy) };
}
