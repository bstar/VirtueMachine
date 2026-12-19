import assert from "node:assert/strict";
import {
  U6_OBJ_RAFT, U6_OBJ_SKIFF, U6_OBJ_SHIP, U6_OBJ_BALLOON, U6_OBJ_DEFLATED_BALLOON, U6_BALLOON_ROOM_OFFSETS,
  u6DriftsOnPassRuntime, u6IsBoardableBoatRuntime, u6VehicleDirRuntime, u6MoverRuntime, normalizeU6VehicleRuntime,
  u6LandCheckOffsetsRuntime, u6ShipFacingRuntime, u6ShipHeadStepRuntime, u6ShipPartsRuntime, u6BoardRuntime, u6BoatFloatsRuntime, u6DirOfStepRuntime, u6TurnFacingRuntime,
  u6UnboardObjectRuntime, u6VehicleFrameAfterStepRuntime, u6VehicleStepDirRuntime, u6VehicleUseRuntime
} from "../u6_vehicle.ts";

assert.equal(u6DirOfStepRuntime(0, -1), 0);
assert.equal(u6DirOfStepRuntime(1, 1), 3);
assert.equal(u6DirOfStepRuntime(-1, -1), 7);
assert.equal(u6DirOfStepRuntime(0, 0), -1);

// MACRO_A: straight steps face their way; a diagonal keeps a facing that is one of its two, else turns half round.
assert.equal(u6TurnFacingRuntime(2, 0), 1);
assert.equal(u6TurnFacingRuntime(1, 0), 0, "north-east keeps north");
assert.equal(u6TurnFacingRuntime(1, 1), 1, "north-east keeps east");
assert.equal(u6TurnFacingRuntime(1, 2), 0, "south turns to north");
assert.equal(u6TurnFacingRuntime(1, 3), 1, "west turns to east");
assert.equal(u6VehicleFrameAfterStepRuntime(U6_OBJ_SKIFF, 0, 4), 2);
assert.equal(u6VehicleFrameAfterStepRuntime(U6_OBJ_RAFT, 0, 4), 0);

// Steering: a skiff goes where it is steered, whatever the wind.
assert.equal(u6VehicleStepDirRuntime({ type: U6_OBJ_SKIFF, dir: 2, wind: 0, groundTile: 0x008 }), 2);
// A raft on still water with no wind goes where it is steered.
assert.equal(u6VehicleStepDirRuntime({ type: U6_OBJ_RAFT, dir: 6, wind: -1, groundTile: 0x002 }), 6);
// Flowing water takes it its way when there is no wind.
assert.equal(u6VehicleStepDirRuntime({ type: U6_OBJ_RAFT, dir: 6, wind: -1, groundTile: 0x00a }), 2);
// A north wind blows it south, which D_181A turns by the flow: still water steered west goes south-west.
assert.equal(u6VehicleStepDirRuntime({ type: U6_OBJ_RAFT, dir: 6, wind: 0, groundTile: 0x002 }), 5);
assert.equal(u6VehicleStepDirRuntime({ type: U6_OBJ_RAFT, dir: 0, wind: 0, groundTile: 0x002 }), 0);
// The balloon needs wind.
assert.equal(u6VehicleStepDirRuntime({ type: U6_OBJ_BALLOON, dir: 0, wind: -1, groundTile: 0 }), null);
assert.equal(u6VehicleStepDirRuntime({ type: U6_OBJ_BALLOON, dir: 0, wind: 6, groundTile: 0 }), 2);

// Floating: water ground, and only water or ignored object tiles over it.
assert.equal(u6BoatFloatsRuntime(0x01, []), true);
assert.equal(u6BoatFloatsRuntime(0x00, []), false);
assert.equal(u6BoatFloatsRuntime(0x03, [{ terrain: 0x01, ignored: false }, { terrain: 0x02, ignored: true }]), true);
assert.equal(u6BoatFloatsRuntime(0x01, [{ terrain: 0x00, ignored: false }]), false);

// Use (C_27A1_5289).
const use = (over: Partial<Parameters<typeof u6VehicleUseRuntime>[0]>) => u6VehicleUseRuntime({
  type: U6_OBJ_SKIFF, quality: 0, onMap: true, own: false, inReach: true, hasDeed: () => false, nextToLand: false, ...over
});
assert.deepEqual(use({}), { kind: "board" });
assert.deepEqual(use({ onMap: false }), { kind: "refuse", line: "Not usable" });
assert.deepEqual(use({ quality: 3 }), { kind: "refuse", line: "A deed is required." });
assert.deepEqual(use({ quality: 3, hasDeed: (q) => q === 3 }), { kind: "board" });
assert.deepEqual(use({ type: U6_OBJ_RAFT, quality: 3 }), { kind: "board" }, "a raft wants no deed");
assert.deepEqual(use({ type: U6_OBJ_SHIP, quality: 3, inReach: false }), { kind: "refuse", line: "A deed is required." });
assert.deepEqual(use({ inReach: false }), { kind: "refuse", line: "Out of range!" });
assert.deepEqual(use({ own: true }), { kind: "refuse", line: "Only next to land." });
assert.deepEqual(use({ own: true, nextToLand: true }), { kind: "unboard" });

// Board and Unboard: hit points from the quantity, and back; the quality is lost.
const skiff = u6BoardRuntime({ type: U6_OBJ_SKIFF, frame: 1, amount: 0x0320 });
assert.deepEqual(skiff, { type: U6_OBJ_SKIFF, frame: 1, hp: 0x20 });
assert.deepEqual(u6UnboardObjectRuntime(skiff), { type: U6_OBJ_SKIFF, frame: 1, amount: 0x20 });
assert.deepEqual(normalizeU6VehicleRuntime({ type: U6_OBJ_RAFT, frame: 0, hp: 5 }), { type: U6_OBJ_RAFT, frame: 0, hp: 5 });
assert.equal(normalizeU6VehicleRuntime(null), null);
assert.equal(normalizeU6VehicleRuntime({ type: 1 }), null);

// The balloon: boarded like a raft, flown, and left folded up (OBJ_1A4 frame 0).
assert.equal(u6IsBoardableBoatRuntime(U6_OBJ_BALLOON), true);
assert.equal(u6IsBoardableBoatRuntime(U6_OBJ_DEFLATED_BALLOON), false);
assert.deepEqual(use({ type: U6_OBJ_BALLOON, quality: 3 }), { kind: "board" }, "the balloon wants no deed");
const balloon = u6BoardRuntime({ type: U6_OBJ_BALLOON, frame: 3, amount: 0 });
assert.deepEqual(u6UnboardObjectRuntime(balloon), { type: U6_OBJ_DEFLATED_BALLOON, frame: 0, amount: 0 });
assert.equal(u6MoverRuntime(null), "walker");
assert.equal(u6MoverRuntime(skiff), "boat");
assert.equal(u6MoverRuntime(balloon), "balloon");

// Pass aboard a raft or the balloon drifts with the wind; calm, or another vehicle, stays.
assert.equal(u6DriftsOnPassRuntime(balloon, 2), true);
assert.equal(u6DriftsOnPassRuntime({ type: U6_OBJ_RAFT, frame: 0, hp: 1 }, 0), true);
assert.equal(u6DriftsOnPassRuntime(balloon, -1), false);
assert.equal(u6DriftsOnPassRuntime(skiff, 2), false);
assert.equal(u6DriftsOnPassRuntime(null, 2), false);

// C_27A1_49C3's loop: x outer, y inner, from (-1, -1), which it skips.
const loopOrder: Array<[number, number]> = [];
for (let si = 0; si < 3; si += 1) for (let di = 0; di < 3; di += 1) if (si || di) loopOrder.push([si - 1, di - 1]);
assert.deepEqual(U6_BALLOON_ROOM_OFFSETS, loopOrder.filter(([dx, dy]) => dx || dy), "the party's own cell is always taken");

// The ship: middle frames 9 + 2 × facing, its bow a step ahead (frame - 8) and its stern a step behind (frame + 8).
assert.equal(u6IsBoardableBoatRuntime(U6_OBJ_SHIP), true);
assert.equal(u6MoverRuntime({ type: U6_OBJ_SHIP, frame: 9, hp: 1 }), "ship");
assert.equal(u6ShipFacingRuntime(15), 3);
assert.deepEqual(u6ShipPartsRuntime(15), [{ role: "bow", frame: 7, dx: -1, dy: 0 }, { role: "stern", frame: 23, dx: 1, dy: 0 }]);
assert.deepEqual(u6ShipPartsRuntime(9), [{ role: "bow", frame: 1, dx: 0, dy: -1 }, { role: "stern", frame: 17, dx: 0, dy: 1 }]);
assert.equal(u6VehicleFrameAfterStepRuntime(U6_OBJ_SHIP, 15, 4), 13, "turns south");
assert.equal(u6VehicleFrameAfterStepRuntime(U6_OBJ_SHIP, 13, 3), 13, "a diagonal keeps its facing");
assert.equal(u6VehicleFrameAfterStepRuntime(U6_OBJ_SHIP, 15, 1), 11, "or turns about when it must");
// OBJ_getHead: the bow facing north (terrain 0x22) leads south to the middle (0xa0, with 0x80).
assert.deepEqual(u6ShipHeadStepRuntime(0x22), { dx: 0, dy: 1, flag: 0x80 });
assert.equal(u6ShipHeadStepRuntime(0xa0), null, "the middle is its own head");
// C_27A1_51C4: a ship looks to its sides only, by bit 2 of its frame.
assert.deepEqual(u6LandCheckOffsetsRuntime({ type: U6_OBJ_SHIP, frame: 9, hp: 1 }), [[1, 0], [-1, 0]]);
assert.deepEqual(u6LandCheckOffsetsRuntime({ type: U6_OBJ_SHIP, frame: 11, hp: 1 }), [[0, 1], [0, -1]]);
assert.equal(u6LandCheckOffsetsRuntime(skiff).length, 8);
// Use of a ship at sea: by its skiff if it carries one (Unboard(0)).
assert.deepEqual(use({ type: U6_OBJ_SHIP, own: true, skiffAboard: true }), { kind: "unboard_to_skiff" });
assert.deepEqual(use({ type: U6_OBJ_SHIP, own: true, skiffAboard: true, nextToLand: true }), { kind: "unboard" });
assert.deepEqual(use({ own: true, skiffAboard: true }), { kind: "refuse", line: "Only next to land." }, "only a ship carries one");
const ship = normalizeU6VehicleRuntime({ type: U6_OBJ_SHIP, frame: 9, hp: 100, parts: { bow: { amount: 150, status: 0 }, stern: null } });
assert.deepEqual(ship, { type: U6_OBJ_SHIP, frame: 9, hp: 100, parts: { bow: { amount: 150, status: 0 }, stern: null } });

// GetDirection of a ship: the one kept by its last step or broadside, else its facing's; a stored one comes back.
assert.equal(u6VehicleDirRuntime({ type: U6_OBJ_SHIP, frame: 11, hp: 50 }), 2);
assert.equal(u6VehicleDirRuntime({ type: U6_OBJ_SHIP, frame: 11, hp: 50, dir: 1 }), 1);
assert.deepEqual(normalizeU6VehicleRuntime({ type: U6_OBJ_SHIP, frame: 11, hp: 50, dir: 5 }), { type: U6_OBJ_SHIP, frame: 11, hp: 50, dir: 5 });

console.log("u6_vehicle_test: ok");
