/**
 * The party leader's step (C_1E0F_1B0E), apart from the vehicles' ways
 * (`u6_vehicle.ts`): a drunk leader staggers, and a diagonal step is refused
 * when both cells beside it are blocked.
 */

export const U6_HIC = "Hic!";

/** DrunkCounter is an unsigned char: drinking past 255 wraps it. */
export const U6_DRUNK_COUNTER_MASK = 0xff;

/**
 * "Hic!": past three drinks, half the steps go a way rolled from 0 to 7.
 * Returns that way, or null for the step as asked. `rand` is OSI_rand, rolled
 * only when drunk enough.
 */
export function u6DrunkStaggerRuntime(drunkCounter: number, rand: (lo: number, hi: number) => number): number | null {
  if (!(drunkCounter > 3) || !rand(0, 1)) return null;
  return rand(0, 7);
}

/**
 * A diagonal step the walker rule lets through is still refused when both
 * the cells beside it, along x and along y, are blocked. `canStep` is asked
 * of offsets from where the step starts.
 */
export function u6StepSqueezedRuntime(dx: number, dy: number, canStep: (ox: number, oy: number) => boolean): boolean {
  return dx !== 0 && dy !== 0 && !canStep(dx, 0) && !canStep(0, dy);
}

/** The hour's end sobers a little (C_0A33_1355). */
export function u6SoberHourRuntime(drunkCounter: number): number {
  return drunkCounter > 0 ? drunkCounter - 1 : 0;
}
