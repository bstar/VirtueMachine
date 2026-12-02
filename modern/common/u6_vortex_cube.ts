/**
 * The vortex cube (C_27A1_5FAC). It works only when it holds something of
 * each frame 0 to 7 (any type: the original looks at frames only, meant for
 * the eight moonstones), the Britannian lens lies at 0x399, 0x353 and the
 * Gargoyle lens at 0x39D, 0x353 on the surface, the Codex lies at 0x39B,
 * 0x353, and the view's centre is within five tiles of the Codex. Then the
 * Codex vanishes and the ending begins; otherwise it prints "No effect".
 */

/** OBJ_03E. */
export const U6_OBJ_VORTEX_CUBE = 0x03e;
/** OBJ_18A, OBJ_18C, OBJ_03B. */
export const U6_OBJ_BRITANNIAN_LENS = 0x18a;
export const U6_OBJ_GARGOYLE_LENS = 0x18c;
export const U6_OBJ_CODEX = 0x03b;
export const U6_VORTEX_BRITANNIAN_LENS_PLACE = { x: 0x399, y: 0x353, z: 0 } as const;
export const U6_VORTEX_GARGOYLE_LENS_PLACE = { x: 0x39d, y: 0x353, z: 0 } as const;
export const U6_VORTEX_CODEX_PLACE = { x: 0x39b, y: 0x353, z: 0 } as const;
/** CON_printf "\nThe Codex has vanished!\n". */
export const U6_VORTEX_CODEX_VANISHED_TEXT = "The Codex has vanished!";
const VORTEX_REACH = 5;

export type U6VortexCubeSourcesRuntime = {
  /** GetFrame of each object directly inside the cube (FindInv .. NextInv). */
  frames: readonly number[];
  hasBritannianLens: boolean;
  hasGargoyleLens: boolean;
  hasCodex: boolean;
  /** MapX, MapY: the view's centre. */
  viewX: number;
  viewY: number;
};

/** Whether every condition of C_27A1_5FAC holds, in its order. */
export function u6VortexCubeWorksRuntime(src: U6VortexCubeSourcesRuntime): boolean {
  const held = new Set(src.frames.map((frame) => frame | 0));
  for (let frame = 0; frame < 8; frame += 1) if (!held.has(frame)) return false;
  if (!src.hasBritannianLens || !src.hasGargoyleLens || !src.hasCodex) return false;
  return !(
    src.viewX - VORTEX_REACH > U6_VORTEX_CODEX_PLACE.x || src.viewX + VORTEX_REACH < U6_VORTEX_CODEX_PLACE.x ||
    src.viewY - VORTEX_REACH > U6_VORTEX_CODEX_PLACE.y || src.viewY + VORTEX_REACH < U6_VORTEX_CODEX_PLACE.y
  );
}
