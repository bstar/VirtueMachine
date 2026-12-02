/**
 * The two moons. Each day of the 28-day month sets both phases (D_036A); with
 * the hour that gives each moon's place in the sky (D_2CC7, D_2CC9, set by
 * C_0A33_1355). A moon whose place is 0 to 14 is up and is drawn on the sky
 * strip (C_2FC1_19C5); the blue moongates stand while either is up.
 */

/** D_036A: each moon's phase on days 1 to 28. */
const MOON_PHASES: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [7, 0], [7, 7], [6, 6], [6, 5], [5, 4], [5, 3], [4, 2], [3, 1], [3, 0], [2, 0], [2, 7], [1, 6], [1, 5],
  [0, 4], [7, 3], [7, 2], [6, 1], [6, 0], [5, 0], [5, 7], [4, 6], [3, 5], [3, 4], [2, 3], [2, 2], [1, 1], [1, 0]
];

export type U6MoonsRuntime = {
  /** D_2CC6, D_2CC8: the phases, 0 to 7. */
  phases: [number, number];
  /** D_2CC7, D_2CC9: the places in the sky, 0 to 23 or 251 to 255; below 15 the moon is up. */
  places: [number, number];
};

/** C_0A33_1355 as the hour changes. */
export function u6MoonsRuntime(day: number, hour: number): U6MoonsRuntime {
  const [a, b] = MOON_PHASES[(((Math.trunc(day) - 1) % 28) + 28) % 28];
  // An int remainder kept in an unsigned char: late in the day a moon's place is 251 to 255, below the horizon.
  const place = (v: number) => (v % 24) & 0xff;
  return { phases: [a, b], places: [place(a * 3 + 18 - hour), place(b * 3 + 20 - hour)] };
}


/** A place of 0 to 14 is in the sky. */
export function isU6MoonUpRuntime(place: number): boolean {
  return place >= 0 && place <= 14;
}
