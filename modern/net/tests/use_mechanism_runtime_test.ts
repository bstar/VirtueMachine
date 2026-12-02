import assert from "node:assert/strict";
import { isU6MechanismUseTypeRuntime, u6DrawbridgeUseRuntime, u6LeverUseRuntime, u6PassthroughUseRuntime } from "../use_mechanism_runtime.ts";
import type { DrawbridgePieceRuntime } from "../use_mechanism_runtime.ts";

assert.ok(isU6MechanismUseTypeRuntime(0x116));
assert.ok(isU6MechanismUseTypeRuntime(0x118 | 0x400));
assert.equal(isU6MechanismUseTypeRuntime(0x117), false);

const nobody = () => false;
// C_27A1_5DF2
assert.deepEqual(u6PassthroughUseRuntime({ type: 0x116, frame: 0, x: 10, y: 20, actorAt: nobody }), { text: "Open the passthrough.", change: { x: 10, y: 19, frame: 2 } });
assert.deepEqual(u6PassthroughUseRuntime({ type: 0x118, frame: 0, x: 10, y: 20, actorAt: () => true }), { text: "Open the passthrough.", change: { x: 9, y: 20, frame: 2 } }, "opening never checks for actors");
assert.deepEqual(u6PassthroughUseRuntime({ type: 0x116, frame: 2, x: 10, y: 19, actorAt: nobody }), { text: "Close the passthrough.", change: { x: 10, y: 20, frame: 0 } });
assert.deepEqual(u6PassthroughUseRuntime({ type: 0x118, frame: 3, x: 9, y: 20, actorAt: nobody }), { text: "Close the passthrough.", change: { x: 10, y: 20, frame: 1 } });
const asked: Array<[number, number]> = [];
assert.deepEqual(u6PassthroughUseRuntime({ type: 0x118, frame: 2, x: 9, y: 20, actorAt: (x, y) => { asked.push([x, y]); return true; } }), { text: "Not now!", change: null });
assert.deepEqual(asked, [[10, 20]], "only the cell it slides back into is checked");

// C_27A1_4479 / C_27A1_4672
type Bar = { key: string };
const gate: Bar = { key: "gate" };
const lever = (args: { type?: number; quality?: number; markers: Array<{ x: number; y: number; frame: number }>; bars?: Record<string, Bar>; actors?: string[] }) => u6LeverUseRuntime<Bar>({
  type: args.type ?? 0x10c, quality: args.quality ?? 1, markers: args.markers,
  findAt: (x, y, type) => { assert.equal(type, (args.type ?? 0x10c) === 0x10c ? 0x136 : 0x0af); return args.bars?.[`${x},${y}`] ?? null; },
  actorAt: (x, y) => (args.actors ?? []).includes(`${x},${y}`)
});
assert.deepEqual(lever({ quality: 0, markers: [{ x: 1, y: 1, frame: 1 }] }), { text: "Switch the lever, strange, nothing happened.", toggle: true, changes: [] }, "quality 0 searches nothing");
assert.deepEqual(lever({ markers: [] }).text, "Switch the lever, strange, nothing happened.");
assert.deepEqual(lever({ markers: [{ x: 1, y: 1, frame: 1 }], bars: { "1,1": gate } }), { text: "Switch the lever, you hear a noise.", toggle: true, changes: [{ kind: "delete", obj: gate }] });
assert.deepEqual(lever({ markers: [{ x: 1, y: 1, frame: 1 }, { x: 2, y: 1, frame: 3 }] }).changes, [
  { kind: "add", x: 1, y: 1, type: 0x136, frame: 1 },
  { kind: "add", x: 2, y: 1, type: 0x136, frame: 3 }
], "marker frame bit 1 picks the portcullis frame");
assert.deepEqual(lever({ markers: [{ x: 1, y: 1, frame: 1 }, { x: 2, y: 1, frame: 1 }, { x: 3, y: 1, frame: 1 }], actors: ["2,1"] }), {
  text: "Switch the lever, can't close the portcullis.", toggle: true, changes: [{ kind: "add", x: 1, y: 1, type: 0x136, frame: 1 }]
}, "an actor stops the lever, and earlier markers keep their portcullis");
assert.deepEqual(lever({ markers: [{ x: 1, y: 1, frame: 1 }], bars: { "1,1": gate }, actors: ["1,1"] }).changes, [{ kind: "delete", obj: gate }], "raising a portcullis ignores actors");
assert.deepEqual(lever({ markers: [{ x: 1, y: 1, frame: 1 }, { x: 1, y: 1, frame: 1 }] }).changes, [], "a second marker on the same cell takes the new portcullis away");
assert.deepEqual(lever({ markers: [{ x: 1, y: 1, frame: 1 }, { x: 1, y: 1, frame: 1 }], bars: { "1,1": gate } }).changes, [
  { kind: "delete", obj: gate }, { kind: "add", x: 1, y: 1, type: 0x136, frame: 1 }
]);
assert.deepEqual(lever({ type: 0x0ae, markers: [{ x: 1, y: 1, frame: 3 }], actors: ["1,1"] }), {
  text: "Operate the switch, you hear a noise.", toggle: true, changes: [{ kind: "add", x: 1, y: 1, type: 0x0af, frame: 0 }]
}, "a switch's force field has frame 0 and does not check for actors");

// C_27A1_3F47 on Castle British's drawbridge: raised at y 385 from x 303 to 310, water to y 389, shore 0x2c at y 390.
const raised: DrawbridgePieceRuntime[] = [
  { x: 303, y: 385, frame: 6, quality: 0 },
  ...[304, 305, 306, 307, 308, 309].map((x) => ({ x, y: 385, frame: 7, quality: 0 })),
  { x: 310, y: 385, frame: 8, quality: 0 }
];
const bridge = (pieces: DrawbridgePieceRuntime[], piece: DrawbridgePieceRuntime, occupied: string[] = []) => u6DrawbridgeUseRuntime({
  piece,
  pieceAt: (x, y) => pieces.some((p) => p.x === x && p.y === y),
  occupiedAt: (x, y) => occupied.includes(`${x},${y}`),
  tileAt: (_x, y) => (y >= 390 ? 0x02c : 0x00e)
});
const lowering = bridge(raised, raised[0]);
assert.equal(lowering.text, "Open the drawbridge.");
assert.deepEqual(lowering.deletes, raised.map(({ x, y }) => ({ x, y })));
const lowered = lowering.adds;
assert.equal(lowered.length, 5 * 7, "four middle rows and the landing row, x 304 to 310");
assert.deepEqual(lowered.slice(0, 7).map((p) => p.frame), [3, 4, 4, 4, 4, 4, 5]);
assert.deepEqual(lowered.slice(28).map((p) => [p.x, p.y, p.frame]), [[304, 390, 0], [305, 390, 1], [306, 390, 1], [307, 390, 1], [308, 390, 1], [309, 390, 1], [310, 390, 2]]);
assert.deepEqual(lowered.filter((p) => p.frame === 3).map((p) => p.y), [386, 387, 388, 389]);
const raising = bridge(lowered, lowered[0]);
assert.equal(raising.text, "Close the drawbridge.");
assert.equal(raising.deletes.length, 35);
assert.deepEqual(raising.adds, raised, "raising restores the original tiles");
// Something on any tile keeps it down; lowering checks only the first width-2 tiles of each water row.
assert.deepEqual(bridge(lowered, lowered[0], ["310,390"]), { text: "Can't close the drawbridge.", deletes: [], adds: [] });
assert.equal(bridge(raised, raised[0], ["308,388"]).text, "Can't open the drawbridge.");
assert.equal(bridge(raised, raised[0], ["309,388"]).text, "Open the drawbridge.", "the original never looks at the last two tiles");
assert.equal(bridge(raised, raised[0], ["304,390"]).text, "Open the drawbridge.", "nor at the landing row");
assert.equal(bridge(raised, { ...raised[1] }).text, "Strange, nothing happened.");
// The quality stays on the raised row's left tile and each lowered row's first tile.
const keyed = bridge(raised, { ...raised[0], quality: 5 });
assert.deepEqual(keyed.adds.filter((p) => p.quality === 5).map((p) => [p.y, p.frame]), [[386, 3], [387, 3], [388, 3], [389, 3]]);
assert.ok(isU6MechanismUseTypeRuntime(0x120), "the crank");

console.log("use_mechanism_runtime_test: ok");
