/**
 * Drop's "How many?" (C_27A1_13BE) and the split it makes: TakeObj from the
 * stack and AddObj of the part dropped, with QualQuan keeping the quality.
 */
import { OBJ_COORD_USE_EQUIP, coordUseOfStatus, u6QuanTypeRuntime } from "./u6_object_constants.ts";

export const U6_HOW_MANY_TEXT = "How many? ";
/** CON_gets(buf, 4) */
export const U6_HOW_MANY_MAX_CHARS = 4;

/** GetQuan for QuanType 2 (the quantity byte), Amount for gold (QuanType 4), 1 otherwise. */
export function u6StackCountRuntime(type: unknown, amount: unknown): number {
  const quanType = u6QuanTypeRuntime(type);
  const value = Number(amount) & 0xffff;
  if (quanType === 2) return value & 0xff;
  if (quanType === 4) return value;
  return 1;
}

/** The count "How many?" asks about, or null when the original does not ask (single objects, readied ones, a count of 1). */
export function u6DropHowManyCountRuntime(obj: { type?: unknown; amount?: unknown; status?: unknown }): number | null {
  if (u6QuanTypeRuntime(obj.type) === 0 || coordUseOfStatus(obj.status) === OBJ_COORD_USE_EQUIP) return null;
  const count = u6StackCountRuntime(obj.type, obj.amount);
  return count === 1 ? null : count;
}

/**
 * The answer to "How many? " (C_27A1_0205 then C_27A1_13BE): Enter on nothing
 * is all of them, Esc, anything not a digit, 0 or more than there are is 0
 * (the drop ends). `line` is the prompt's line as it is left: the original
 * rewrites the answer at column 10 for all and for 0.
 */
export function u6HowManyAnswerRuntime(typed: string, escaped: boolean, count: number): { quantity: number; line: string } {
  const text = escaped ? "" : String(typed || "");
  if (text === "") {
    return escaped ? { quantity: 0, line: `${U6_HOW_MANY_TEXT}0` } : { quantity: count, line: `${U6_HOW_MANY_TEXT}${count}` };
  }
  if (!/^[0-9]+$/.test(text)) return { quantity: 0, line: `${U6_HOW_MANY_TEXT}0` };
  const quantity = Number(text);
  if (quantity === 0 || quantity > count) return { quantity: 0, line: `${U6_HOW_MANY_TEXT}0` };
  return { quantity, line: `${U6_HOW_MANY_TEXT}${text}` };
}

/**
 * The Amount of the part dropped and of what stays, for a stack of `count`
 * split by `quantity` (1 <= quantity < count). QualQuan(GetQual, n) keeps the
 * quality byte of a QuanType 2 stack; gold is all count.
 */
export function u6SplitStackAmountsRuntime(type: unknown, amount: unknown, quantity: number): { dropped: number; remaining: number } {
  const value = Number(amount) & 0xffff;
  const count = u6StackCountRuntime(type, value);
  const n = Math.trunc(quantity);
  if (u6QuanTypeRuntime(type) === 4) return { dropped: n, remaining: count - n };
  const quality = value & 0xff00;
  return { dropped: quality | n, remaining: quality | ((count - n) & 0xff) };
}
