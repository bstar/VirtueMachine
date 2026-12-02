import assert from "node:assert/strict";
import { u6CannonShotRuntime, u6LooseObjectHpRuntime, type CannonWorldRuntime } from "../use_cannon_runtime.ts";

const open: CannonWorldRuntime = { actorOnTop: () => false, tileNos: () => false, tileWin: () => false, objectNos: () => false };

// Nothing in the way: the ball aims six tiles off, is out of range after five, and explodes on the sixth.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, open), { aim: { x: 16, y: 10 }, hit: { x: 16, y: 10 }, exploded: true });
// Frame 0 faces north, 2 south, 3 west.
assert.deepEqual(u6CannonShotRuntime(0, 10, 10, open).hit, { x: 10, y: 4 });
assert.deepEqual(u6CannonShotRuntime(2, 10, 10, open).hit, { x: 10, y: 16 });
assert.deepEqual(u6CannonShotRuntime(3, 10, 10, open).hit, { x: 4, y: 10 });

// An actor three tiles off: the ball reaches it and does not explode.
const actor = { ...open, actorOnTop: (x: number) => x === 13 };
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, actor), { aim: { x: 13, y: 10 }, hit: { x: 13, y: 10 }, exploded: false });

// A wall two tiles off: the ball stops before it, and the explosion is on the wall.
const wall = { ...open, actorOnTop: (x: number) => x === 14, tileNos: (x: number) => x === 12 };
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, wall), { aim: { x: 14, y: 10 }, hit: { x: 12, y: 10 }, exploded: true });
// A wall right in front: D_EBFE starts at the cannon, so the explosion is on that wall.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, { ...open, tileNos: (x) => x === 11 }).hit, { x: 11, y: 10 });
// A window next to the cannon lets the ball through; one further away does not.
const windows = { ...open, tileNos: (x: number) => x === 11 || x === 13, tileWin: (x: number) => x === 11 || x === 13 };
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, windows).hit, { x: 13, y: 10 });
// A blocking object (a closed door) stops it like a wall.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, { ...open, objectNos: (x) => x === 14 }).hit, { x: 14, y: 10 });

// LooseHP on objects: the quantity byte is hit points.
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x12a, frame: 4, amount: 0x0328, quanType: 0, damage: 10 }), { kind: "damaged", amount: 0x031e });
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x12a, frame: 4, amount: 0x0310, quanType: 0, damage: 16 }), { kind: "broken", frame: null });
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x12a, frame: 12, amount: 0x0310, quanType: 0, damage: 60 }), { kind: "none" }, "magically locked doors stand");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x062, frame: 3, amount: 0x0001, quanType: 0, damage: 60 }), { kind: "none" }, "so do magically locked chests");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x07b, frame: 0, amount: 0x0001, quanType: 0, damage: 5 }), { kind: "broken", frame: 2 }, "a mirror shows its broken frame");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x0a3, frame: 0, amount: 0, quanType: 0, damage: 5 }), { kind: "none" }, "no hit points, no harm");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x038, frame: 0, amount: 5, quanType: 2, damage: 5 }), { kind: "none" }, "counted objects");

console.log("use_cannon_runtime_test: ok");
