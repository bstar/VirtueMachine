import assert from "node:assert/strict";
import { u6CannonShotRuntime, u6LooseObjectHpRuntime, type CannonWorldRuntime } from "../use_cannon_runtime.ts";

type Cells = { actorOnTop?: (x: number, y: number) => boolean; tileNos?: (x: number) => boolean; tileWin?: (x: number) => boolean; objectNos?: (x: number, y: number) => boolean };
function world(cells: Cells = {}): CannonWorldRuntime {
  const no = () => false;
  const { actorOnTop = no, tileNos = no, tileWin = no, objectNos = no } = cells;
  return {
    actorOnTop,
    enters: (x, y, adjacent) => ((adjacent && tileWin(x)) || !tileNos(x)) && !objectNos(x, y)
  };
}

// Nothing in the way: the ball aims six tiles off, is out of range after five, and explodes on the sixth.
// The explosion's first missile, to (+2, -1), then carries D_EBFE: the blow lands there.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, world()), { aim: { x: 16, y: 10 }, to: { x: 16, y: 10 }, exploded: true, hit: { x: 18, y: 9 } });
// Frame 0 faces north, 2 south, 3 west.
assert.deepEqual(u6CannonShotRuntime(0, 10, 10, world()).to, { x: 10, y: 4 });
assert.deepEqual(u6CannonShotRuntime(2, 10, 10, world()).to, { x: 10, y: 16 });
assert.deepEqual(u6CannonShotRuntime(3, 10, 10, world()).to, { x: 4, y: 10 });

// An actor three tiles off: the ball reaches it and does not explode.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, world({ actorOnTop: (x) => x === 13 })),
  { aim: { x: 13, y: 10 }, to: { x: 13, y: 10 }, exploded: false, hit: { x: 13, y: 10 } });

// A wall two tiles off: the ball stops before it and explodes on the wall. The
// explosion's first missile leaves the wall and flies clear, and the blow lands where it ends.
const wall = world({ actorOnTop: (x) => x === 14, tileNos: (x) => x === 12 });
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, wall), { aim: { x: 14, y: 10 }, to: { x: 12, y: 10 }, exploded: true, hit: { x: 14, y: 9 } });
// A wall right in front: D_EBFE starts at the cannon, so the explosion is on that wall.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, world({ tileNos: (x) => x === 11 })).to, { x: 11, y: 10 });
// A window next to the cannon lets the ball through; one further away does not.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, world({ tileNos: (x) => x === 11 || x === 13, tileWin: (x) => x === 11 || x === 13 })).to, { x: 13, y: 10 });
// A blocking object (a closed door) stops it like a wall.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, world({ objectNos: (x) => x === 14 })).to, { x: 14, y: 10 });
// The explosion's first missile is stopped at once: the blow lands at the explosion's centre.
assert.deepEqual(u6CannonShotRuntime(1, 10, 10, world({ objectNos: (x, y) => x === 14 || (x === 15 && y === 10) })).hit, { x: 14, y: 10 });

// LooseHP on objects: the quantity byte is hit points.
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x12a, frame: 4, amount: 0x0328, quanType: 0, damage: 10 }), { kind: "damaged", amount: 0x031e });
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x12a, frame: 4, amount: 0x0310, quanType: 0, damage: 16 }), { kind: "broken", frame: null, karma: 0 });
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x12a, frame: 12, amount: 0x0310, quanType: 0, damage: 60 }), { kind: "none" }, "magically locked doors stand");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x062, frame: 3, amount: 0x0001, quanType: 0, damage: 60 }), { kind: "none" }, "so do magically locked chests");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x07b, frame: 0, amount: 0x0001, quanType: 0, damage: 5 }), { kind: "broken", frame: 2, karma: 10 }, "a mirror shows its broken frame, at a cost of 10 karma");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x0a3, frame: 0, amount: 0, quanType: 0, damage: 5 }), { kind: "none" }, "no hit points, no harm");
assert.deepEqual(u6LooseObjectHpRuntime({ type: 0x038, frame: 0, amount: 5, quanType: 2, damage: 5 }), { kind: "none" }, "counted objects");

console.log("use_cannon_runtime_test: ok");
