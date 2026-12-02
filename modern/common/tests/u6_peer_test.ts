import assert from "node:assert/strict";
import { U6_PEER_COLOR, U6_PEER_PICTURE_PIXELS, u6PeerAreaRuntime, u6PeerBoundsRuntime, u6PeerPictureRuntime, u6PeerReachRuntime } from "../u6_peer.ts";

// C_101C_0306: the area is aligned to eight, and its centre is the view's.
assert.deepEqual(u6PeerAreaRuntime(0x133, 0x160), { areaX: 0x120, areaY: 0x150, centreX: 0x13, centreY: 0x10 });
assert.deepEqual(u6PeerAreaRuntime(0x100, 0x100), { areaX: 0xf0, areaY: 0xf0, centreX: 0x10, centreY: 0x10 });

// Near the surface's right and bottom edges only part of the area is drawn.
assert.deepEqual(u6PeerBoundsRuntime(0x3e0, 0x100, 0), { col0: 0, col1: 0x20, row0: 0, row1: 40 });
assert.deepEqual(u6PeerBoundsRuntime(0x100, 0x3e8, 0), { col0: 0, col1: 40, row0: 0, row1: 0x18 });
assert.deepEqual(u6PeerBoundsRuntime(0x3e0, 0x100, 1), { col0: 0, col1: 40, row0: 0, row1: 40 });

const side = U6_PEER_PICTURE_PIXELS;
const GRASS = 0x01;
const WATER = 0x08;
const WALL = 0x10;
const LAVA = 0x20;
const terrain: Record<number, number> = { [WATER]: 0x03, [WALL]: 0x02, [LAVA]: 0x0a, 0x120: 0x02 };
const flags: Record<number, number> = { [WALL]: 0x04, 0x123: 0x80 };
const pixel = (picture: Uint8Array, px: number, py: number) => picture[py * side + px];
const at = { x: 0x133, y: 0x160 };
const { areaX, areaY, centreX, centreY } = u6PeerAreaRuntime(at.x, at.y);
const picture = u6PeerPictureRuntime({
  ...at, z: 0,
  tileAt: (x, y) => (x === areaX + 2 && y === areaY + 2 ? WATER : x === areaX + 3 && y === areaY + 2 ? WALL : x === areaX + 4 && y === areaY + 2 ? LAVA : GRASS),
  terrainOf: (tile) => terrain[tile] ?? 0,
  tileFlagOf: (tile) => flags[tile] ?? 0,
  things: [
    { x: areaX + 6, y: areaY + 2, tile: 0x120 }, // impassable object
    { x: areaX + 7, y: areaY + 2, tile: 0x121 }, // passable object: nothing
    { x: areaX + 9, y: areaY + 2, tile: 0x123 }, // double width: its left half too
    { x: areaX + 12, y: areaY + 2, actor: true }
  ]
});
// A checkerboard: (i + j) odd in the tile's colour, even left black.
assert.equal(pixel(picture, 0 * 4 + 1, 0), U6_PEER_COLOR.passable);
assert.equal(pixel(picture, 0, 0), U6_PEER_COLOR.unseen);
assert.equal(pixel(picture, 2 * 4 + 1, 2 * 4), U6_PEER_COLOR.water);
assert.equal(pixel(picture, 3 * 4 + 1, 2 * 4), U6_PEER_COLOR.impassable);
assert.equal(pixel(picture, 4 * 4 + 1, 2 * 4), U6_PEER_COLOR.damage);
assert.equal(pixel(picture, 6 * 4 + 1, 2 * 4), U6_PEER_COLOR.impassable);
assert.equal(pixel(picture, 7 * 4 + 1, 2 * 4), U6_PEER_COLOR.passable);
// 0x123's left half is 0x122, passable: the grass beneath stays.
assert.equal(pixel(picture, 8 * 4 + 1, 2 * 4), U6_PEER_COLOR.passable);
// An actor fills the other half white.
assert.equal(pixel(picture, 12 * 4, 2 * 4), U6_PEER_COLOR.actor);
assert.equal(pixel(picture, 12 * 4 + 1, 2 * 4), U6_PEER_COLOR.passable);
// The centre is solid white.
for (let i = 0; i < 4; i += 1) assert.equal(pixel(picture, centreX * 4 + i, centreY * 4 + i), U6_PEER_COLOR.actor);

// Underground the walk stops at opaque cells but shows them.
const room = (col: number, row: number) => (col === 10 ? WALL : GRASS);
const reached = u6PeerReachRuntime(5, 5, room, (tile) => flags[tile] ?? 0);
assert.equal(reached[5 * 40 + 9], 1);
assert.equal(reached[5 * 40 + 10], 1, "the wall itself is seen");
assert.equal(reached[5 * 40 + 11], 0, "nothing beyond it");
assert.equal(reached[39 * 40 + 0], 1);
// A window shows past it only along the centre's own row or column, within a step.
const WINDOW = 0x30;
flags[WINDOW] = 0x08;
const windowed = u6PeerReachRuntime(5, 5, (col, row) => (col === 6 ? WINDOW : col > 6 && row === 5 ? GRASS : col > 6 ? WALL : GRASS), (tile) => flags[tile] ?? 0);
assert.equal(windowed[5 * 40 + 7], 1);
assert.equal(windowed[3 * 40 + 7], 0);

console.log("u6_peer_test: ok");
