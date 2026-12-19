import assert from "node:assert/strict";
import {
  U6_REAGENT_TYPES,
  u6CastHeadingRuntime,
  u6CastMovePointsRuntime,
  u6CastRefusalRuntime,
  u6IsSpellRuntime,
  u6SpellbookSpellsRuntime,
  u6SpellCastsRuntime,
  u6SpellCircleRuntime,
  u6SpellNameRuntime,
  u6SpellReagentTypesRuntime,
  u6SpellWordsRuntime
} from "../u6_spells.ts";

const MANDRAKE = 0x045, GARLIC = 0x043, GINSENG = 0x044, ASH = 0x048;

// Names, words of power and circles, from SpellName, SpellCode and MK_CIRCLE.
assert.equal(u6SpellNameRuntime(0x00), "Create Food");
assert.equal(u6SpellWordsRuntime(0x00), "In Mani Ylem");
assert.equal(u6CastHeadingRuntime(0x09), "Light\n\"In Lor\"");
assert.equal(u6SpellWordsRuntime(0x63), "Quas Corp");
assert.equal(u6SpellNameRuntime(0x79), "Tremor");
assert.equal(u6SpellWordsRuntime(0x79), "Vas Por Ylem");
assert.deepEqual([u6SpellCircleRuntime(0x00), u6SpellCircleRuntime(0x35), u6SpellCircleRuntime(0x79)], [1, 4, 8]);
assert.deepEqual([u6IsSpellRuntime(0x09), u6IsSpellRuntime(0x0a), u6IsSpellRuntime(0x80)], [true, false, false]);
assert.deepEqual([u6CastMovePointsRuntime(0x00), u6CastMovePointsRuntime(0x70)], [13, 34]);

// Reagents: one of each the spell needs, in ReagType's order.
assert.deepEqual(u6SpellReagentTypesRuntime(0x00), [MANDRAKE, GARLIC, GINSENG]);
assert.deepEqual(u6SpellReagentTypesRuntime(0x09), [ASH]);
assert.deepEqual(u6SpellReagentTypesRuntime(0x07), []);
assert.equal(U6_REAGENT_TYPES.length, 8);

// Casts: the fewest of any reagent needed, at most 99; Help and Armageddon always once.
const carried = new Map([[MANDRAKE, 3], [GARLIC, 5], [GINSENG, 2], [ASH, 200]]);
const count = (type: number) => carried.get(type) ?? 0;
assert.equal(u6SpellCastsRuntime(0x00, count), 2);
assert.equal(u6SpellCastsRuntime(0x09, count), 99);
assert.equal(u6SpellCastsRuntime(0x01, count), 0, "no nightshade");
assert.equal(u6SpellCastsRuntime(0x07, () => 0), 1);
assert.equal(u6SpellCastsRuntime(0x70, () => 0), 1);

// A spellbook's spells, in order; one of quality 0xff holds them all.
assert.deepEqual(u6SpellbookSpellsRuntime([[0x09, 0x00, 0x09]]), [0x00, 0x09]);
assert.deepEqual(u6SpellbookSpellsRuntime([[0x10], [0x01]]), [0x01, 0x10]);
assert.equal(u6SpellbookSpellsRuntime([[0xff]]).length, 80);
assert.deepEqual(u6SpellbookSpellsRuntime([]), []);

// What stops a cast, in C_1944_4926's order.
assert.equal(u6CastRefusalRuntime(0x20, { level: 2, magic: 30 }, 5), "\n\nYour level is not high enough.\n");
assert.equal(u6CastRefusalRuntime(0x20, { level: 3, magic: 2 }, 5), "\n\nNot enough magic points.\n");
assert.equal(u6CastRefusalRuntime(0x20, { level: 3, magic: 3 }, 0), "\n\nNo Reagents.\n");
assert.equal(u6CastRefusalRuntime(0x20, { level: 3, magic: 3 }, 1), null);
assert.equal(u6CastRefusalRuntime(0x07, { level: 1, magic: 1 }, 1), null);

console.log("u6_spells_test: ok");
