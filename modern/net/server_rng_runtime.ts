import { randomInt } from "node:crypto";

/** OSI_rand(lo, hi): a uniform integer in [lo, hi], both ends included. */
export type OsiRandRuntime = (lo: number, hi: number) => number;

/**
 * The server's OSI_rand. A seed makes the sequence repeatable (mulberry32),
 * for tests and replays; without one every draw comes from the OS.
 */
export function createOsiRandRuntime(seed?: number | null): OsiRandRuntime {
  if (seed == null || !Number.isFinite(seed)) {
    return (lo, hi) => (hi < lo ? lo : randomInt(lo, hi + 1));
  }
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (lo, hi) => (hi < lo ? lo : lo + Math.floor(next() * (hi - lo + 1)));
}

/** VM_SERVER_RNG_SEED, when set to an integer. */
export function serverRngSeedFromEnvRuntime(env: Record<string, string | undefined>): number | null {
  const raw = String(env.VM_SERVER_RNG_SEED ?? "").trim();
  return /^-?\d+$/.test(raw) ? Number(raw) : null;
}

/**
 * A second, independent stream from the same seed, for draws the passing of
 * time makes on its own (the wind). The original has one OSI_rand, but there
 * the clock only moves between commands; on the server it moves with the
 * wall clock, so sharing the stream would make every seeded roll depend on
 * how many game minutes happened to pass first.
 */
export function clockRngSeedRuntime(seed: number | null): number | null {
  return seed == null ? null : (seed ^ 0x57494e44) >>> 0;
}
