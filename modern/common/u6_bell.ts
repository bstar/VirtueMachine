/**
 * A bell or its pull chain (C_27A1_338D). The bell's animation (the animdata
 * entry for BaseTile[OBJ_0EC]) is held at each of its four frames for four
 * redraws in turn, then put back: every bell in view swings. Then the bell
 * rings (OSI_playWavedNote(2000, 1, 16000, 20000, -1), the SFX_BELL note).
 * Nothing is printed after the name.
 */

/** OBJ_0EC. */
export const U6_OBJ_BELL = 0x0ec;
/** OBJ_1A3: the chain that rings it. */
export const U6_OBJ_BELL_PULL = 0x1a3;
/** di = 0 .. 0x0f: the redraws of the swing. */
export const U6_BELL_SWING_STEPS = 16;

/** The animation frame shown at a step of the swing, from the entry's first. */
export function u6BellSwingFrameRuntime(step: number): number {
  return step >> 2;
}
