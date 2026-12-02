/**
 * The crystal ball (C_27A1_5935). The user may be hurt instead: when
 * OSI_rand(1, 30) < (45 - INTEL) / 2 they lose 1 to 10 hit points. Otherwise
 * it asks for a latitude, then a longitude, each up to four characters of
 * degrees and a compass letter (C_27A1_0205). One out of range rewrites the
 * line's answer as "0" and the ball shows nothing. Otherwise the view goes to
 * that place on the user's level (C_1944_39A1, Wizard Eye without its
 * flourish): it sees everything, with the eye `0x034` at its centre, and the
 * direction keys move it, at most 41 times, until Esc or a map tile of
 * TIL_0FC or above. Then "Done" follows a blank line.
 */

/** OBJ_09B. */
export const U6_OBJ_CRYSTAL_BALL = 0x09b;
/** OBJ_034: the eye Wizard Eye moves about. */
export const U6_OBJ_WIZARD_EYE = 0x034;
export const U6_CRYSTAL_BALL_INSTRUCTIONS = "Enter degrees followed by N, S, E or W.";
export const U6_CRYSTAL_BALL_LATITUDE_TEXT = "At latitude=";
export const U6_CRYSTAL_BALL_LONGITUDE_TEXT = "  longitude=";
/** CON_gets(bp_0e, 4). */
export const U6_CRYSTAL_BALL_MAX_CHARS = 4;
/** CON_gotoxy(12, line); "0   ": what a refused answer leaves on its line. */
export const U6_CRYSTAL_BALL_REFUSED_ANSWER = "0";
/** D_0DDC[7]. */
export const U6_CRYSTAL_BALL_DONE_TEXT = "Done";

/** C_27A1_2D61: the ball hurts a user whose INTEL is too low for the roll. */
export function u6CrystalBallHurtsRuntime(intelligence: number, rand: (lo: number, hi: number) => number): boolean {
  return rand(1, 30) < Math.trunc((45 - intelligence) / 2);
}

export type U6CrystalBallAxisRuntime = "latitude" | "longitude";

/**
 * C_27A1_0205: the digits, then the first other character names the
 * direction: S or E counts as is, N or W negated, anything else 100. No
 * letter at all is 100 too.
 */
export function u6CrystalBallDegreesRuntime(text: string, axis: U6CrystalBallAxisRuntime): number {
  let degrees = 0;
  for (const ch of text) {
    if (ch >= "0" && ch <= "9") {
      degrees = degrees * 10 + (ch.charCodeAt(0) - 48);
      continue;
    }
    const letter = ch.toUpperCase();
    if (axis === "latitude") return letter === "S" ? degrees : letter === "N" ? -degrees | 0 : 100;
    return letter === "E" ? degrees : letter === "W" ? -degrees | 0 : 100;
  }
  return 100;
}

/** The latitudes and longitudes the ball accepts: -44..80 and -37..88. */
export function u6CrystalBallInRangeRuntime(degrees: number, axis: U6CrystalBallAxisRuntime): boolean {
  return axis === "latitude" ? degrees >= -44 && degrees <= 80 : degrees >= -37 && degrees <= 88;
}

/** Where the view goes: eight tiles a degree from 0x130, 0x168; a quarter of that below the surface. */
export function u6CrystalBallPlaceRuntime(latitude: number, longitude: number, z: number): { x: number; y: number } {
  let x = 0x130 + longitude * 8;
  let y = 0x168 + latitude * 8;
  if (z !== 0) {
    x >>= 2;
    y >>= 2;
  }
  return { x, y };
}

/** C_1944_39A1's 40, counted down below 0: how many moves the eye has. */
export const U6_WIZARD_EYE_MOVES = 41;
const WIZARD_EYE_STOP_TILE = 0x0fc;

/** Whether the eye still waits for a key: moves left, and not on a map tile of TIL_0FC or above. */
export function u6WizardEyeWaitsRuntime(movesLeft: number, tile: number): boolean {
  return movesLeft > 0 && tile < WIZARD_EYE_STOP_TILE;
}
