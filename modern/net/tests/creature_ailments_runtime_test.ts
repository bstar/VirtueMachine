import assert from "node:assert/strict";
import { U6_NPC_STATUS } from "../../common/u6_actor_stats.ts";
import { U6_AI, U6_ALIGNMENT } from "../../common/u6_creature.ts";
import {
  u6CreatureDexRuntime,
  u6CreatureFallAsleepRuntime,
  u6CreatureIdleRuntime,
  u6CreatureIntRuntime,
  u6CreatureMinuteRuntime,
  u6CreatureProtectionAdjustRuntime,
  u6CreatureStrRuntime,
  u6CreatureWakeRuntime
} from "../creature_ailments_runtime.ts";
import { createCreatureStoreRuntime, type ServerCreatureRuntime } from "../creature_runtime.ts";
import { creatureProtectionRuntime, u6DoHitCreatureRuntime, u6LooseHpCreatureRuntime } from "../combat_runtime.ts";

function scripted(values: number[]) {
  const rand = (lo: number, hi: number) => {
    if (!values.length) throw new Error(`unscripted roll ${lo}..${hi}`);
    const v = values.shift() as number;
    assert.ok(v >= lo && v <= hi, `roll ${v} outside ${lo}..${hi}`);
    return v;
  };
  return { rand, left: () => values.length };
}

/** A class with a body shape (OBJ_155 frame 3); sleep does not take it, but SetTypeUnconscious does not ask. */
const WITH_BODY = 0x16a;
/** A class with none: it sleeps in its own shape. */
const NO_BODY = 0x162;

function creature(type: number, fields: Partial<ServerCreatureRuntime> = {}): ServerCreatureRuntime {
  return {
    id: 0x1000, type, frame: 2, x: 11, y: 10, z: 0, mode: U6_AI.ASSAULT, comMode: U6_AI.ASSAULT, points: 0, dex: 20, alignment: U6_ALIGNMENT.EVIL,
    direction: 0, walking: false, str: 30, int: 9, hp: 40, level: 1, egg_key: "e", arrest_of: null, possessions: [], ...fields
  };
}

// The getters: a curse takes three, down to 1; a sleeper's dexterity is 1.
{
  const c = creature(NO_BODY, { str: 2, int: 9, dex: 20, cursed: true });
  assert.equal(u6CreatureStrRuntime(c), 1);
  assert.equal(u6CreatureIntRuntime(c), 6);
  assert.equal(u6CreatureDexRuntime(c), 17);
  c.status = U6_NPC_STATUS.ASLEEP;
  assert.equal(u6CreatureDexRuntime(c), 1);
  assert.equal(u6CreatureProtectionAdjustRuntime(c), -3);
  c.cursed = false;
  c.status = U6_NPC_STATUS.PROTECTED;
  assert.equal(u6CreatureProtectionAdjustRuntime(c), 3);
  assert.equal(creatureProtectionRuntime(c), 3);
}

// Asleep, it lies in its body's shape at frame 0, and wakes to its type at frame 0.
{
  const c = creature(WITH_BODY);
  u6CreatureFallAsleepRuntime(c);
  assert.deepEqual({ type: c.type, frame: c.frame }, { type: 0x155, frame: 0 });
  assert.ok(u6CreatureIdleRuntime(c));
  assert.ok(u6CreatureWakeRuntime(c));
  assert.deepEqual({ type: c.type, frame: c.frame }, { type: WITH_BODY, frame: 0 });
  assert.equal(c.status, 0);
  assert.equal(u6CreatureWakeRuntime(c), false);
  const plain = creature(NO_BODY);
  u6CreatureFallAsleepRuntime(plain);
  assert.equal(plain.type, NO_BODY);
}

// A graze wakes a sleeper; so does a wound.
{
  const store = createCreatureStoreRuntime();
  const c = creature(WITH_BODY, { hp: 40 });
  store.creatures.push(c);
  u6CreatureFallAsleepRuntime(c);
  const attacker = { key: "p", x: 10, y: 10, alignment: U6_ALIGNMENT.GOOD, player: true };
  // No damage: grazed, with no roll.
  u6DoHitCreatureRuntime(store, { attacker, creature: c, name: "rotworm", damage: 0, selected: false, rand: scripted([]).rand, canStand: () => true });
  assert.equal(c.type, WITH_BODY);
  u6CreatureFallAsleepRuntime(c);
  u6LooseHpCreatureRuntime(store, c, 5, scripted([]).rand, () => true);
  assert.equal(c.type, WITH_BODY);
  assert.equal(c.hp, 35);
}

// The minute: rolls in the original's order, poison takes a point.
{
  const c = creature(NO_BODY, { int: 9, str: 30, cursed: true, invisible: true, status: U6_NPC_STATUS.PROTECTED | U6_NPC_STATUS.PARALYZED | U6_NPC_STATUS.ASLEEP | U6_NPC_STATUS.POISONED });
  const lost: number[] = [];
  // invisible: 0, int 6 <= 20 → visible; protected: 0, 6 <= 3? no; cursed: 0, 6 >= 5 → lifted;
  // paralyzed: 0, 30 >= 30 → free; asleep: 0 → wakes; poison: protected, no roll.
  const r = scripted([0, 20, 0, 3, 0, 5, 0, 30, 0]);
  u6CreatureMinuteRuntime(c, r.rand, (_c, p) => lost.push(p));
  assert.equal(r.left(), 0);
  assert.equal(c.invisible, false);
  assert.equal(c.cursed, false);
  assert.equal(c.status, U6_NPC_STATUS.PROTECTED | U6_NPC_STATUS.POISONED);
  assert.equal(lost.length, 0);
  c.status = U6_NPC_STATUS.POISONED;
  u6CreatureMinuteRuntime(c, scripted([0]).rand, (_c, p) => lost.push(p));
  assert.deepEqual(lost, [1]);
  // Charm wears off after the curse's roll: its own side again, and its fighting mode.
  const charmed = creature(NO_BODY, { int: 9, charmed: true, alignment: U6_ALIGNMENT.EVIL, bk_alignment: U6_ALIGNMENT.NEUTRAL, comMode: U6_AI.WANDER });
  u6CreatureMinuteRuntime(charmed, scripted([0, 9]).rand, () => undefined);
  assert.deepEqual([charmed.charmed, charmed.alignment, charmed.mode], [false, U6_ALIGNMENT.NEUTRAL, U6_AI.WANDER]);
}
