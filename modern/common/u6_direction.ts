/**
 * AdvanceDir's eight directions, 0 North round clockwise to 7 Northwest:
 * DirNames, DirIncrX and DirIncrY (seg_0903).
 */

export const U6_DIRECTION_NAMES = ["North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest"] as const;

/** [DirIncrX, DirIncrY] by AdvanceDir. */
export const U6_DIRECTION_STEPS: ReadonlyArray<readonly [number, number]> = [
  [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]
];

/**
 * The key that answers a direction prompt (C_0C9C's CON_getch): the arrows
 * and the numeric keypad give CMD_80 with AdvanceDir; null for any other key.
 */
export function u6DirectionForKeyRuntime(key: string, code = ""): number | null {
  switch (key) {
    case "ArrowUp": return 0;
    case "ArrowRight": return 2;
    case "ArrowDown": return 4;
    case "ArrowLeft": return 6;
    case "PageUp": return 1;
    case "PageDown": return 3;
    case "End": return 5;
    case "Home": return 7;
  }
  switch (code) {
    case "Numpad8": return 0;
    case "Numpad9": return 1;
    case "Numpad6": return 2;
    case "Numpad3": return 3;
    case "Numpad2": return 4;
    case "Numpad1": return 5;
    case "Numpad4": return 6;
    case "Numpad7": return 7;
  }
  return null;
}
