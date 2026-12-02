import assert from "node:assert/strict";
import { WORLD_USE_HOUSEHOLD_TYPES } from "../../common/world_use_contract.ts";
import { isU6HouseholdUseTypeRuntime, u6HouseholdUseRuntime, u6SextantReadingRuntime, type HouseholdUseInputRuntime } from "../use_household_runtime.ts";

type Obj = { key: string; type: number };
const target: Obj = { key: "target", type: 0 };
const plan = (type: number, inventory: Obj[] = [], strength = 20, carriedWeight = 0) => u6HouseholdUseRuntime<Obj>({
  type, target: { ...target, type },
  findInvType: (t) => inventory.find((o) => o.type === t) ?? null,
  strength, carriedWeight
} satisfies HouseholdUseInputRuntime<Obj>);

for (const type of WORLD_USE_HOUSEHOLD_TYPES) assert.ok(isU6HouseholdUseTypeRuntime(type), `0x${type.toString(16)} has a handler`);
assert.equal(isU6HouseholdUseTypeRuntime(0x062), false);
assert.equal(isU6HouseholdUseTypeRuntime("toString"), false);
assert.equal(plan(0x062), null);

// C_27A1_4E6F: the drink is deleted whatever its amount, and DrunkCounter rises.
const drink = plan(0x074)!;
assert.equal(drink.text, "You drink it.");
assert.deepEqual(drink.effects.map((e) => e.kind), ["delete", "drunk"]);

assert.deepEqual(plan(0x0a9), { text: "Squeak!", effects: [] });
assert.deepEqual(plan(0x061), { text: "You study the scroll!", effects: [{ kind: "speaks_gargish" }] });

// C_27A1_37D3: an empty honey jar becomes a jar of honey.
assert.deepEqual(plan(0x0b6), { text: "You need a honey jar.", effects: [] });
const jar = { key: "jar", type: 0x0b7 };
assert.deepEqual(plan(0x0b6, [jar]), { text: "Done", effects: [{ kind: "set_type", obj: jar, type: 0x0b8 }] });

// C_27A1_376D: milk becomes butter and an empty bucket.
assert.deepEqual(plan(0x0b5), { text: "You need some milk.", effects: [] });
const milk = { key: "milk", type: 0x0b4 };
assert.deepEqual(plan(0x0b5, [milk])?.effects, [{ kind: "delete", obj: milk }, { kind: "give", type: 0x060 }, { kind: "give", type: 0x0b2 }]);

// C_27A1_3661: STREN * 20 must reach the carried weight plus 32 (the water).
const bucket = { key: "bucket", type: 0x0b2 };
assert.deepEqual(plan(0x0e9), { text: "You need a bucket.", effects: [] });
assert.equal(plan(0x0e9, [bucket], 10, 168)?.text, "Done", "200 is enough for 168 + 32");
assert.equal(plan(0x0e9, [bucket], 10, 169)?.text, "The bucket of water is too heavy for you.");
assert.deepEqual(plan(0x0e9, [bucket], 10, 0)?.effects, [{ kind: "delete", obj: bucket }, { kind: "give", type: 0x0b3 }]);

// C_27A1_36E7: the cow fills the bucket with milk on the same terms.
assert.deepEqual(plan(0x1ac), { text: "You need a bucket.", effects: [] });
assert.equal(plan(0x1ac, [bucket], 10, 168)?.text, "Done");
assert.equal(plan(0x1ac, [bucket], 10, 169)?.text, "The bucket of milk is too heavy for you.");
assert.deepEqual(plan(0x1ac, [bucket], 10, 0)?.effects, [{ kind: "delete", obj: bucket }, { kind: "give", type: 0x0b4 }]);

// C_27A1_4D46: only the tiles NW, under and SE of the actor are looked at.
const fish = (wet: Array<[number, number]>, opts: { caughtFish?: boolean; draws?: number[]; strength?: number; carriedWeight?: number } = {}) => {
  const draws = [...(opts.draws ?? [0])];
  const asked: Array<[number, number]> = [];
  const result = u6HouseholdUseRuntime<Obj>({
    type: 0x108, target: { ...target, type: 0x108 }, findInvType: () => null,
    strength: opts.strength ?? 20, carriedWeight: opts.carriedWeight ?? 0,
    fishing: {
      wetAt: (dx, dy) => { asked.push([dx, dy]); return wet.some(([x, y]) => x === dx && y === dy); },
      caughtFish: opts.caughtFish ?? false,
      rand: (lo, hi) => { assert.deepEqual([lo, hi], [0, 4]); return draws.shift()!; }
    }
  })!;
  return { ...result, asked, drawsLeft: draws.length };
};
assert.equal(fish([]).text, "You need to stand next to water.");
assert.deepEqual([...new Set(fish([]).asked.map(String))], ["-1,-1", "0,0", "1,1"], "the original's loop never looks north, east, south or west");
assert.equal(fish([[0, 1]]).text, "You need to stand next to water.", "water due south is missed, as in the original");
assert.deepEqual(fish([[1, 1]]), { text: "Got it!", effects: [{ kind: "catch_fish", type: 0x109 }], asked: [[-1, -1], [-1, -1], [-1, -1], [0, 0], [0, 0], [1, 1]], drawsLeft: 0 });
assert.equal(fish([[-1, -1]], { draws: [3] }).text, "Didn't get a fish.");
const caught = fish([[-1, -1]], { caughtFish: true });
assert.deepEqual([caught.text, caught.drawsLeft], ["Didn't get a fish.", 1], "no draw once a fish was caught this hour");
assert.equal(fish([[0, 0]], { strength: 10, carriedWeight: 195 }).text, "Got it!", "200 carries 195 + 5");
assert.deepEqual(fish([[0, 0]], { strength: 10, carriedWeight: 196 }), { text: "Got it, but can't carry it.", effects: [], asked: [[-1, -1], [-1, -1], [-1, -1], [0, 0]], drawsLeft: 0 });
assert.equal(plan(0x108)?.text, "You need to stand next to water.", "without terrain there is no water");

// C_27A1_4E9B: asked first, then the wish is matched without case and granted one time in five.
const fountain = (wish: string | undefined, opts: { draws?: number[]; strength?: number; carriedWeight?: number } = {}) => {
  const draws = [...(opts.draws ?? [0])];
  const result = u6HouseholdUseRuntime<Obj>({
    type: 0x0ea, target: { ...target, type: 0x0ea }, findInvType: () => null,
    strength: opts.strength ?? 20, carriedWeight: opts.carriedWeight ?? 0, wish,
    rand: (lo, hi) => { assert.deepEqual([lo, hi], [0, 4]); return draws.shift()!; }
  })!;
  return { ...result, drawsLeft: draws.length };
};
assert.deepEqual(fountain(undefined), { text: "Make a wish?", effects: [], prompt: "wish", drawsLeft: 1 });
assert.deepEqual(fountain("mUTTON"), { text: "You got food.", effects: [{ kind: "give", type: 0x081 }], drawsLeft: 0 });
for (const word of ["Food", "Wine", "Fruit", "meat"]) assert.equal(fountain(word).text, "You got food.");
assert.deepEqual(fountain("gold"), { text: "No effect", effects: [], drawsLeft: 1 }, "no roll for a wish the fountain does not know");
assert.deepEqual(fountain("Mead"), { text: "No effect", effects: [], drawsLeft: 1 }, "the original's table has Meat, not Nuvie's Mead");
assert.equal(fountain("").text, "No effect", "Esc at Wish for: leaves the wish empty");
assert.equal(fountain(" food").text, "No effect", "stricmp: spaces count");
assert.equal(fountain("Food", { draws: [1] }).text, "Failed");
assert.equal(fountain("Food", { strength: 10, carriedWeight: 198 }).text, "You got food.", "200 carries 198 + 2");
assert.deepEqual(fountain("Food", { strength: 10, carriedWeight: 199 }), { text: "You got food, but you can't carry it.", effects: [], drawsLeft: 0 });

// C_27A1_60D6: the fan turns the wind one step; below ground the breeze changes nothing.
const fan = (dir: number, z: number) => u6HouseholdUseRuntime<Obj>({
  type: 0x0d4, target: { ...target, type: 0x0d4 }, findInvType: () => null, strength: 20, carriedWeight: 0,
  wind: { dir, z }, rand: () => 1
})!;
assert.deepEqual(fan(2, 0), { text: "You feel a breeze.", effects: [{ kind: "wind", dir: 3 }] });
assert.deepEqual(fan(-1, 0).effects, [{ kind: "wind", dir: 0 }], "calm turns to N");
assert.deepEqual(fan(2, 2), { text: "You feel a breeze.", effects: [] });
assert.deepEqual(plan(0x0d4), { text: "You feel a breeze.", effects: [] });

// C_1944_42AC: the sextant reads degrees from Lord British's throne; in the dungeons it is not usable.
const sextant = (x: number, y: number, z: number) => u6HouseholdUseRuntime<Obj>({
  type: 0x05d, target: { ...target, type: 0x05d }, findInvType: () => null, strength: 20, carriedWeight: 0, position: { x, y, z }
});
assert.deepEqual(sextant(0x130, 0x168, 0), { text: "0{N, 0{W", effects: [] }, "zero reads north and west");
assert.equal(sextant(0x130 + 16, 0x168 + 9, 0)?.text, "1{S, 2{E");
assert.equal(sextant(0x130 - 1, 0x168 - 8, 0)?.text, "1{N, 1{W", "the shift rounds toward minus infinity");
assert.equal(sextant(0x50, 0x60, 5)?.text, u6SextantReadingRuntime({ x: 0x140, y: 0x180, z: 0 }), "level tiles count four times");
assert.equal(sextant(10, 10, 1)?.text, "Not usable");

console.log("use_household_runtime_test: ok");
