import assert from "node:assert/strict";
import { U6_MANTRAS, isU6RuneTypeRuntime, u6RuneUseRuntime } from "../use_rune_runtime.ts";

const HONESTY = 0x0f2;
const SPIRITUALITY = 0x0f8;
const none = () => null;
const shrinesOf = (plan: ReturnType<typeof u6RuneUseRuntime>) => ("shrines" in plan ? plan.shrines : null);
assert.equal(isU6RuneTypeRuntime(HONESTY), true);
assert.equal(isU6RuneTypeRuntime(0x0f9), true);
assert.equal(isU6RuneTypeRuntime(0x0fa), false);
assert.equal(U6_MANTRAS[6], "Om");

// Asked first, "Mantra: " waits for the line.
assert.deepEqual(u6RuneUseRuntime({ type: HONESTY, moonstoneFrameAt: none }), { prompt: "mantra", text: "Mantra: " });
// Another virtue's mantra, or none, is wrong; case does not matter (stricmp).
assert.deepEqual(u6RuneUseRuntime({ type: HONESTY, mantra: "Mu", moonstoneFrameAt: none }), { text: "Wrong mantra!", shrines: [] });
assert.deepEqual(u6RuneUseRuntime({ type: HONESTY, mantra: "", moonstoneFrameAt: none }), { text: "Wrong mantra!", shrines: [] });
assert.deepEqual(u6RuneUseRuntime({ type: HONESTY, mantra: "aHM", moonstoneFrameAt: none }), { text: "No effect", shrines: [] }, "right mantra, no shrine");
assert.equal(u6RuneUseRuntime({ type: 0x0f7, mantra: "Summx", moonstoneFrameAt: none }).text, "No effect", "only four characters are read: Summ");

// The moonstone of the rune's virtue beside the user: Done.
const at = (cells: Record<string, number>) => (dx: number, dy: number) => cells[`${dx},${dy}`] ?? null;
assert.deepEqual(u6RuneUseRuntime({ type: SPIRITUALITY, mantra: "om", moonstoneFrameAt: at({ "1,-1": 6 }) }), { text: "Done", shrines: [{ dx: 1, dy: -1 }] });
assert.equal(u6RuneUseRuntime({ type: SPIRITUALITY, mantra: "Om", moonstoneFrameAt: at({ "1,-1": 5 }) }).text, "No effect", "another virtue's moonstone");
assert.deepEqual(shrinesOf(u6RuneUseRuntime({ type: HONESTY, mantra: "Ahm", moonstoneFrameAt: at({ "0,0": 0 }) })), [], "not under the user");
// Each column clears at most one: the inner loop breaks, the outer goes on.
assert.deepEqual(
  shrinesOf(u6RuneUseRuntime({ type: HONESTY, mantra: "Ahm", moonstoneFrameAt: at({ "-1,-1": 0, "-1,1": 0, "1,0": 0 }) })),
  [{ dx: -1, dy: -1 }, { dx: 1, dy: 0 }]
);

console.log("use_rune_runtime_test: ok");
