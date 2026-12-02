import assert from "node:assert/strict";
import { consoleLineKeyRuntime, wishPromptKeyRuntime, type WishPromptRuntime } from "../ui/wish_prompt_runtime.ts";

const answer: WishPromptRuntime = { stage: "answer" };
assert.deepEqual(wishPromptKeyRuntime(answer, "y"), { kind: "edit", prompt: { stage: "wish", typed: "" }, line: "Wish for: " }, "keys are upper-cased");
assert.deepEqual(wishPromptKeyRuntime(answer, "Y").kind, "edit");
for (const key of ["n", "Enter", "Escape", "ArrowUp", " "]) assert.deepEqual(wishPromptKeyRuntime(answer, key), { kind: "decline" }, key);
assert.deepEqual(wishPromptKeyRuntime(answer, "Shift"), { kind: "ignore" });

const typeAll = (keys: string[]) => {
  let prompt: WishPromptRuntime = { stage: "wish", typed: "" };
  for (const key of keys) {
    const step = wishPromptKeyRuntime(prompt, key);
    if (step.kind === "ignore") continue;
    if (step.kind !== "edit") return step;
    prompt = step.prompt;
  }
  return prompt;
};
assert.deepEqual(typeAll(["F", "o", "o", "d", "Enter"]), { kind: "submit", wish: "Food", line: "Wish for: Food" });
assert.deepEqual(typeAll([..."abcdefghijk", "Enter"]), { kind: "submit", wish: "abcdefghi", line: "Wish for: abcdefghi" }, "at most 9 characters");
assert.deepEqual(typeAll(["M", "x", "Backspace", "e", "a", "t", "Enter"]), { kind: "submit", wish: "Meat", line: "Wish for: Meat" });
assert.deepEqual(typeAll(["Backspace", "Enter"]), { kind: "submit", wish: "", line: "Wish for: " }, "Backspace on nothing does nothing");
assert.deepEqual(typeAll(["F", "o", "Escape"]), { kind: "submit", wish: "", line: "Wish for: " }, "Esc clears the line and ends it");
assert.deepEqual(typeAll(["F", "é", "Tab", "ArrowLeft", "Enter"]), { kind: "submit", wish: "F", line: "Wish for: F" }, "only printable ASCII is typed");
assert.deepEqual(typeAll(["Shift", "F", "Enter"]), { kind: "submit", wish: "F", line: "Wish for: F" });

// CON_gets on its own: the mantra's four characters, the drop's "How many? ".
assert.deepEqual(consoleLineKeyRuntime("Sum", "m", 4), { kind: "edit", typed: "Summ" });
assert.deepEqual(consoleLineKeyRuntime("Summ", "x", 4), { kind: "ignore" }, "full");
assert.deepEqual(consoleLineKeyRuntime("Su", "Backspace", 4), { kind: "edit", typed: "S" });
assert.deepEqual(consoleLineKeyRuntime("Su", "Enter", 4), { kind: "submit", typed: "Su", escaped: false });
assert.deepEqual(consoleLineKeyRuntime("Su", "Escape", 4), { kind: "submit", typed: "", escaped: true });
assert.deepEqual(consoleLineKeyRuntime("", "Shift", 4), { kind: "ignore" });

console.log("ui_wish_prompt_runtime_test: ok");
