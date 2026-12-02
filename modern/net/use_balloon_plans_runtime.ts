/**
 * The balloon plans (C_27A1_47F3). The party must carry a mammoth silk bag,
 * a balloon basket, a cauldron and a rope, anywhere in a pack (C_1703_04C6,
 * any quality). Each one missing prints its own line. With all four they are
 * deleted, and a balloon (OBJ_1A4, frame 0, free to take) appears where the
 * user stands: "Done!". The lines follow a blank line.
 *
 * Pure: the caller finds the parts and makes the change.
 */

/** OBJ_10E. */
export const U6_OBJ_BALLOON_PLANS = 0x10e;
/** OBJ_1A4: the balloon the parts make. */
export const U6_OBJ_BALLOON = 0x1a4;
export const U6_BALLOON_DONE_TEXT = "Done!";

/** The parts, in the order the plans ask for them, and the line when one is missing. */
export const U6_BALLOON_PARTS: readonly { type: number; missing: string }[] = [
  { type: 0x1a5, missing: "Missing a mammoth silk bag." },
  { type: 0x1a6, missing: "Missing a balloon basket." },
  { type: 0x093, missing: "Missing a cauldron." },
  { type: 0x11c, missing: "Missing a rope." }
];

export type U6BalloonPlansPlanRuntime<T> =
  | { kind: "missing"; lines: string[] }
  | { kind: "built"; lines: string[]; parts: T[] };

export function u6BalloonPlansUseRuntime<T>(findPart: (type: number) => T | null): U6BalloonPlansPlanRuntime<T> {
  const found = U6_BALLOON_PARTS.map((part) => findPart(part.type));
  const missing = U6_BALLOON_PARTS.filter((_, i) => found[i] === null).map((part) => part.missing);
  if (missing.length) return { kind: "missing", lines: missing };
  return { kind: "built", lines: [U6_BALLOON_DONE_TEXT], parts: found as T[] };
}
