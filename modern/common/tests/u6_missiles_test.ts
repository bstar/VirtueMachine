import assert from "node:assert/strict";
import {
  u6MagicWindTargetsRuntime,
  u6WebTargetsRuntime,
  U6_EXPLOSION_OFFSETS,
  U6_EXPLOSION_RANGE,
  U6_MISSILE_ATTR,
  U6_TILE_CANNONBALL,
  U6_TILE_EXPLOSION,
  u6MissileAngleRuntime,
  u6MissileFlightRuntime,
  u6MissileRangeRuntime
} from "../u6_missiles.ts";

// D_2A5C: east, north, west and south.
assert.equal(u6MissileAngleRuntime(5, 0), 0x00);
assert.equal(u6MissileAngleRuntime(0, -5), 0x20);
assert.equal(u6MissileAngleRuntime(-5, 0), 0x40);
assert.equal(u6MissileAngleRuntime(0, 5), 0x60);

// D_196C.
assert.equal(u6MissileRangeRuntime(3, 3), 4);
assert.equal(u6MissileRangeRuntime(-2, 1), 2);
assert.equal(u6MissileRangeRuntime(8, 0), Infinity);

// The cannon: a cannonball (missile type 0, six pixels a redraw) five tiles east.
{
  const entered: string[] = [];
  const flight = u6MissileFlightRuntime({
    from: { x: 100, y: 50 }, to: [{ x: 105, y: 50 }], maxRange: 5, tile: U6_TILE_CANNONBALL, attr: 0,
    enters: (tx, ty, adjacent) => { entered.push(`${tx},${ty},${adjacent}`); return true; }
  });
  assert.deepEqual(entered, ["101,50,true", "102,50,false", "103,50,false", "104,50,false", "105,50,false"]);
  assert.equal(flight.reached, true);
  assert.deepEqual(flight.ends, [{ x: 105, y: 50 }]);
  assert.deepEqual(flight.redraws.map((r) => r.step), [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 78]);
  assert.deepEqual(flight.redraws[0].sprites, [{ dst: 0, px: 100 * 16 + 9, py: 50 * 16 + 8, rot: -0x40 }]);
  assert.deepEqual(flight.redraws[2].sound, { id: 5, index: 12 });
  assert.equal(flight.trail, false);
}

// A wall three tiles on: the ball stops on entering it, and is no longer drawn there.
{
  const flight = u6MissileFlightRuntime({
    from: { x: 100, y: 50 }, to: [{ x: 106, y: 50 }], maxRange: 5, tile: U6_TILE_CANNONBALL, attr: 0,
    enters: (tx) => tx !== 103
  });
  assert.equal(flight.reached, false);
  assert.deepEqual(flight.ends, [{ x: 103, y: 50 }], "the tile it was refused is its last");
  // Pixel step 40 enters tile 103 (8 + 41 = 49 = 3 * 16 + 1); 36 is the last redraw.
  assert.equal(flight.redraws.at(-1)!.step, 36);
}

// Out of range: tile 106 is not entered at all, so the ball's last tile is 105.
{
  const flight = u6MissileFlightRuntime({
    from: { x: 100, y: 50 }, to: [{ x: 106, y: 50 }], maxRange: 5, tile: U6_TILE_CANNONBALL, attr: 0, enters: () => true
  });
  assert.equal(flight.reached, false);
  assert.deepEqual(flight.ends, [{ x: 105, y: 50 }]);
}

// Out of view: no redraw and no sound.
{
  const flight = u6MissileFlightRuntime({
    from: { x: 100, y: 50 }, to: [{ x: 102, y: 50 }], maxRange: 5, tile: U6_TILE_CANNONBALL, attr: 0,
    enters: () => true, visible: () => false
  });
  assert.equal(flight.redraws.length, 0);
}

// An explosion: 16 missiles leaving a trail, a redraw every six pixels with the explosion's sound.
{
  const flight = u6MissileFlightRuntime({
    from: { x: 10, y: 10 },
    to: U6_EXPLOSION_OFFSETS.map((o) => ({ x: 10 + o.dx, y: 10 + o.dy })),
    maxRange: U6_EXPLOSION_RANGE, tile: U6_TILE_EXPLOSION,
    attr: U6_MISSILE_ATTR.TRAIL | U6_MISSILE_ATTR.EXPLOSION_SOUND, enters: () => true
  });
  assert.equal(flight.trail, true);
  assert.equal(flight.reached, true);
  assert.deepEqual(flight.redraws.map((r) => r.step), [0, 6, 12, 18, 24, 30]);
  assert.deepEqual(flight.redraws[1].sound, { id: 16, index: 6 });
  assert.equal(flight.redraws[0].sprites.length, 16);
  // Missile 0 flies to (+2, -1): D_2A5C[6][9] = 0x09, less the explosion tile's 0x20.
  assert.equal(flight.redraws[0].sprites[0].rot, 0x09 - 0x20);
}

// A missile that stops costs the missiles after it that step.
{
  const free = u6MissileFlightRuntime({
    from: { x: 10, y: 10 }, to: [{ x: 9, y: 10 }, { x: 12, y: 10 }], maxRange: 3, tile: U6_TILE_EXPLOSION, attr: 0, enters: () => true
  });
  const blocked = u6MissileFlightRuntime({
    from: { x: 10, y: 10 }, to: [{ x: 9, y: 10 }, { x: 12, y: 10 }], maxRange: 3, tile: U6_TILE_EXPLOSION, attr: 0,
    enters: (_tx, _ty, _adjacent, dst) => dst !== 0
  });
  assert.deepEqual(free.ends[1], { x: 12, y: 10 });
  const lastFree = free.redraws.at(-1)!.sprites.find((s) => s.dst === 1)!;
  const lastBlocked = blocked.redraws.at(-1)!.sprites.find((s) => s.dst === 1)!;
  assert.equal(lastBlocked.px, lastFree.px - 1);
  assert.equal(blocked.redraws.some((r) => r.sprites.some((s) => s.dst === 0 && r.step >= 9)), false);
}

// C_2FC1_131E: the web's missiles go about the target clockwise from north, then to it.
assert.deepEqual(u6WebTargetsRuntime({ x: 5, y: 5 }), [
  { x: 5, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 }, { x: 4, y: 4 }, { x: 5, y: 5 }
]);

// MagicWind (D_19AC): three east fans north and south; two north-east fans west and south; a cell south-west, east and north.
assert.deepEqual(u6MagicWindTargetsRuntime({ x: 10, y: 10 }, { x: 13, y: 10 }), [
  { x: 13, y: 10 }, { x: 13, y: 9 }, { x: 13, y: 11 }, { x: 13, y: 8 }, { x: 13, y: 12 }
]);
assert.deepEqual(u6MagicWindTargetsRuntime({ x: 10, y: 10 }, { x: 12, y: 8 }), [
  { x: 12, y: 8 }, { x: 11, y: 8 }, { x: 12, y: 9 }, { x: 10, y: 8 }, { x: 12, y: 10 }
]);
assert.deepEqual(u6MagicWindTargetsRuntime({ x: 10, y: 10 }, { x: 9, y: 11 }), [
  { x: 9, y: 11 }, { x: 10, y: 11 }, { x: 9, y: 10 }, { x: 11, y: 11 }, { x: 9, y: 9 }
]);

console.log("u6_missiles_test: ok");
