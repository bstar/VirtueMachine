import assert from "node:assert/strict";
import { buildConversationVmContext, conversationMacroSymbolToIndex } from "../conversation/text_runtime.ts";
import { decodeConversationResponseOpcodeAware } from "../conversation/vm_runtime.ts";

// seg_16E1 TALK_initTalk: the #-variables from the talking character and the NPC.
const ctx = buildConversationVmContext({
  hour: 9, partySize: 3, objNum: 5,
  vars: { A: 18, K: 84, L: 1, Q: 1, W: 0x91, Y: 161, "3": 7, Z: "x" }
});
const v = (sym: string) => ctx.varInt[conversationMacroSymbolToIndex(sym)];
assert.deepEqual([v("A"), v("K"), v("L"), v("Q"), v("W"), v("Y"), v("H")], [18, 84, 1, 1, 0x91, 161, 9]);
assert.equal(v("O"), 2, "#O is the party less the Avatar");
assert.equal(v("3"), 0, "#0 to #9 always start at 0");
assert.equal(v("Z"), 0, "only numbers are taken");

// OP_ADDKARMA and OP_SUBKARMA take one factor each, and the script runs on past them.
const changes: string[] = [];
ctx.changeKarma = (kind, amount) => changes.push(`${kind} ${amount}`);
const script = new Uint8Array([0xc4, 5, 0xa7, 0xc5, 0xd4, 0x2c, 0x01, 0xa7, 0xc4, 2, 3, 0x90, 0xa7, 0xee]);
decodeConversationResponseOpcodeAware(script, 0, script.length, { vmContext: ctx });
assert.deepEqual(changes, ["add 5", "sub 300", "add 5"]);

console.log("conversation_karma_test: ok");
