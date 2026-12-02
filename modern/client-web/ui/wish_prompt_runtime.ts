/**
 * The fountain's console prompt (C_27A1_4E9B): "Make a wish?" waits for one
 * key (CON_getch, upper-cased by C_0C9C_1D59) and only Y goes on; then
 * "Wish for: " reads a line (CON_gets): printable characters up to 9,
 * Backspace, Enter to finish, Esc to clear it and finish.
 */

export const WISH_PROMPT_TEXT = "Make a wish?";
export const WISH_FOR_TEXT = "Wish for: ";
/** CON_gets(bp_0a, 9) */
export const WISH_MAX_CHARS = 9;

export type WishPromptRuntime = { stage: "answer" } | { stage: "wish"; typed: string };

export type WishPromptStepRuntime =
  /** A key that produces no character, such as Shift on its own. */
  | { kind: "ignore" }
  /** Anything but Y at "Make a wish?": the line ends and nothing happens. */
  | { kind: "decline" }
  /** The prompt goes on, and the console's last line now reads `line`. */
  | { kind: "edit"; prompt: WishPromptRuntime; line: string }
  /** The wish is made: send it, with `line` as the console's last line. */
  | { kind: "submit"; wish: string; line: string };

/** Keys a DOS keyboard never delivers on their own. */
const SILENT_KEYS: ReadonlySet<string> = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock", "Dead", "Unidentified", "OS"]);

/** A key that CON_getch never sees, such as Shift on its own. */
export function isSilentConsoleKeyRuntime(key: string): boolean {
  return SILENT_KEYS.has(key);
}

/** One key at the prompt, by its `KeyboardEvent.key`. */
export function wishPromptKeyRuntime(prompt: WishPromptRuntime, key: string): WishPromptStepRuntime {
  if (isSilentConsoleKeyRuntime(key)) return { kind: "ignore" };
  if (prompt.stage === "answer") {
    if (key.toUpperCase() !== "Y") return { kind: "decline" };
    return { kind: "edit", prompt: { stage: "wish", typed: "" }, line: WISH_FOR_TEXT };
  }
  const typed = prompt.typed;
  if (key === "Enter") return { kind: "submit", wish: typed, line: WISH_FOR_TEXT + typed };
  if (key === "Escape") return { kind: "submit", wish: "", line: WISH_FOR_TEXT };
  let next = typed;
  if (key === "Backspace") next = typed.slice(0, -1);
  else if (key.length === 1 && key >= " " && key <= "~" && typed.length < WISH_MAX_CHARS) next = typed + key;
  return { kind: "edit", prompt: { stage: "wish", typed: next }, line: WISH_FOR_TEXT + next };
}
