/**
 * C_27A1_2FD1: Use on a torch, OBJ_05A. A lit torch goes out for good; an
 * unlit one is lit (frame 1, LIT, 200 minutes of burning) and, when carried,
 * readied in a free hand. One torch is split off a stack first. Pure: the
 * caller applies the plan to the world.
 */
import { U6_OBJ_TORCH } from "../common/u6_equipment.ts";
import { OBJ_COORD_USE_EQUIP, OBJ_COORD_USE_LOCXYZ, coordUseOfStatus } from "../common/u6_object_constants.ts";

/** ObjStatus LIT */
export const U6_OBJ_STATUS_LIT = 0x80;
/** SetQuan(objNum, 200): the minutes a lit torch burns (seg_0A33 counts them down). */
export const U6_TORCH_BURN_MINUTES = 200;
/** The frame of a lit torch. */
export const U6_TORCH_LIT_FRAME = 1;

export function isU6TorchTypeRuntime(type: unknown): boolean {
  return (Number(type) & 0x3ff) === U6_OBJ_TORCH;
}

export type U6TorchUsePlanRuntime =
  /** IsLit: DeleteObj, then '\n' and BurnOutMsg. */
  | { kind: "burned_out"; lines: ["", "A torch burned out."] }
  /** Equipment[SLOT_RHND] && Equipment[SLOT_LHND] */
  | { kind: "no_free_hand"; lines: ["", "No free hand to hold the torch."] }
  | {
    kind: "lit";
    lines: ["", "Torch is lit."];
    /**
     * GetQuan > 1: one torch is split off and lit, and the stack keeps the
     * rest. On the map it is AddObj at the stack's cell with the stack's
     * frame and quality; carried, it is AddInvObj(OBJ_05A, EQUIP, 1, actor).
     */
    split: boolean;
    /** The torch lit is a bag object (INVEN or CONTAINED, not split): SetCoordUse(EQUIP) into a free hand. */
    ready: boolean;
  };

export function u6TorchUsePlanRuntime(input: {
  status: unknown;
  amount: unknown;
  /** Both hands of the user hold something (a two-handed weapon fills both). */
  handsFull: boolean;
}): U6TorchUsePlanRuntime {
  const status = Number(input.status) & 0xff;
  if (status & U6_OBJ_STATUS_LIT) return { kind: "burned_out", lines: ["", "A torch burned out."] };
  if (input.handsFull) return { kind: "no_free_hand", lines: ["", "No free hand to hold the torch."] };
  const split = (Number(input.amount) & 0xff) > 1;
  const coordUse = coordUseOfStatus(status);
  return {
    kind: "lit", lines: ["", "Torch is lit."], split,
    ready: !split && coordUse !== OBJ_COORD_USE_LOCXYZ && coordUse !== OBJ_COORD_USE_EQUIP
  };
}

/** The Amount of a torch once lit: its quality byte with 200 minutes to burn. */
export function u6LitTorchAmountRuntime(amount: unknown): number {
  return (Number(amount) & 0xff00) | U6_TORCH_BURN_MINUTES;
}
