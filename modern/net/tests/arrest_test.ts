import assert from "node:assert/strict";
import {
  U6_ARREST_LINES,
  u6ArrestAnswerRuntime,
  u6ArrestAsksRuntime,
  u6JailItemsRuntime
} from "../../common/u6_arrest.ts";
import {
  createCreatureStoreRuntime,
  u6CreatureEggPortedRuntime,
  u6HueAndCryRuntime,
  u6ResistArrestRuntime,
  type ServerCreatureRuntime
} from "../creature_runtime.ts";
import { U6_AI, U6_ALIGNMENT, U6_OBJ_GUARD, U6_OBJ_HORSE } from "../../common/u6_creature.ts";

// ArrestMsg, a line at a time, waiting on its ":".
assert.deepEqual(U6_ARREST_LINES, ["", "\"Thou art under arrest!\"", "", "\"Wilt thou come quietly?\"", "", ":"]);

// The guard asks once TalkFlags[5] & 0x80 is set, as it is from the start (0xa1).
assert.equal(u6ArrestAsksRuntime([0, 0, 0, 0, 0, 0xa1]), true);
assert.equal(u6ArrestAsksRuntime([0, 0, 0, 0, 0, 0x21]), false);

// Y or N, either case; nothing else answers.
assert.equal(u6ArrestAnswerRuntime("y"), "Y");
assert.equal(u6ArrestAnswerRuntime("N"), "N");
assert.equal(u6ArrestAnswerRuntime("q"), null);
assert.equal(u6ArrestAnswerRuntime(undefined), null);

// The jail: lock picks taken, the jail key to the desk, the door locked when anything is carried.
{
  const held = [{ type: 0x03f, quality: 0 }, { type: 0x040, quality: 9 }, { type: 0x040, quality: 3 }, { type: 0x058, quality: 0 }];
  const jail = u6JailItemsRuntime(held);
  assert.deepEqual(jail.remove, [held[0]]);
  assert.deepEqual(jail.toDesk, [held[1]]);
  assert.equal(jail.lockDoor, true);
  assert.equal(u6JailItemsRuntime([]).lockDoor, false);
}

// Hatching: horses, and guards that graze, keep watch, assault or keep the battle lines.
assert.equal(u6CreatureEggPortedRuntime({ type: U6_OBJ_HORSE, qual: U6_AI.SHY, quan: 1 }), true);
assert.equal(u6CreatureEggPortedRuntime({ type: U6_OBJ_GUARD, qual: U6_AI.AI_10, quan: 1 }), true);
assert.equal(u6CreatureEggPortedRuntime({ type: U6_OBJ_GUARD, qual: U6_AI.ASSAULT, quan: 1 }), true);
assert.equal(u6CreatureEggPortedRuntime({ type: U6_OBJ_GUARD, qual: U6_AI.FRONT, quan: 1 }), true);
assert.equal(u6CreatureEggPortedRuntime({ type: U6_OBJ_GUARD, qual: U6_AI.LIKE, quan: 1 }), false);
assert.equal(u6CreatureEggPortedRuntime({ type: 0x162, qual: U6_AI.SHY, quan: 1 }), true, "a mouse is a plain beast");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x171, qual: U6_AI.ASSAULT, quan: 1 }), true, "a drake casts only fireball and lightning");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x159, qual: U6_AI.ASSAULT, quan: 1 }), true, "a squid casts magic arrow and lightning");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x157, qual: U6_AI.ASSAULT, quan: 1 }), true, "insects");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x163, qual: U6_AI.ASSAULT, quan: 1 }), true, "a gazer casts sleep, paralyze and charm");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x15a, qual: U6_AI.ASSAULT, quan: 1 }), true, "a sea serpent casts fireball, flame wind and fire field");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x175, qual: U6_AI.ASSAULT, quan: 1 }), true, "a wisp casts sleep and paralyze, and teleports");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x177, qual: U6_AI.ASSAULT, quan: 1 }), true, "a slime divides as it is struck");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x169, qual: U6_AI.ASSAULT, quan: 1 }), true, "a giant spider casts web");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x161, qual: U6_AI.ASSAULT, quan: 1 }), true, "a gremlin robs");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x16c, qual: U6_AI.ASSAULT, quan: 1 }), true, "a slug dissolves");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x1a8, qual: U6_AI.ASSAULT, quan: 1 }), true, "a cyclops shakes the ground");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x19b, qual: U6_AI.ASSAULT, quan: 1 }), true, "a dragon casts its whole list");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x176, qual: U6_AI.ASSAULT, quan: 1 }), true, "a hydra and its tentacles");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x165, qual: U6_AI.ASSAULT, quan: 1 }), true, "a corpser drags its victims under");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x19d, qual: 0x0b, quan: 8 }), true, "a silver serpent and its body");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x17a, qual: U6_AI.GRAZE, quan: 1 }), true, "a mage casts its whole list");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x15f, qual: U6_AI.ASSAULT, quan: 3 }), true, "wolves that assault");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x1ab, qual: U6_AI.UNFRIENDLY, quan: 2 }), true, "ants");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x1ab, qual: U6_AI.UNFRIENDLY, quan: 2, mutant: true }), true, "two-headed ants");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x173, qual: U6_AI.FRONT, quan: 1 }), true, "trolls in the front line");

function creature(over: Partial<ServerCreatureRuntime>): ServerCreatureRuntime {
  return {
    id: 0x1000, type: U6_OBJ_GUARD, frame: 0, x: 100, y: 100, z: 0, mode: U6_AI.GRAZE, comMode: U6_AI.GRAZE, points: 0, dex: 30,
    alignment: U6_ALIGNMENT.NEUTRAL, str: 30, int: 9, hp: 100, level: 4, egg_key: "", direction: 0, walking: false, arrest_of: null, possessions: [],
    ...over
  };
}

// C_2337_1B0E: neutral guards within 32 arrest; other neutral creatures within six take fright.
{
  const store = createCreatureStoreRuntime();
  const near = creature({ id: 1, x: 120 });
  const far = creature({ id: 2, x: 132 });
  const evil = creature({ id: 3, alignment: U6_ALIGNMENT.EVIL });
  const below = creature({ id: 4, z: 1 });
  const horse = creature({ id: 5, type: U6_OBJ_HORSE, x: 104 });
  const still = creature({ id: 6, type: U6_OBJ_HORSE, x: 102, mode: U6_AI.MOTIONLESS });
  const wanders = creature({ id: 7, type: U6_OBJ_HORSE, x: 102, mode: U6_AI.WANDER });
  const distant = creature({ id: 8, type: U6_OBJ_HORSE, x: 106 });
  store.creatures.push(near, far, evil, below, horse, still, wanders, distant);
  assert.equal(u6HueAndCryRuntime(store, { key: "thief", x: 100, y: 100, z: 0 }), true);
  assert.deepEqual([near.mode, near.arrest_of], [U6_AI.ARREST, "thief"]);
  assert.equal(far.mode, U6_AI.GRAZE, "32 away is too far");
  assert.equal(evil.mode, U6_AI.GRAZE);
  assert.equal(below.mode, U6_AI.GRAZE);
  assert.equal(horse.mode, U6_AI.FEAR);
  assert.equal(still.mode, U6_AI.MOTIONLESS);
  assert.equal(wanders.mode, U6_AI.WANDER, "AI_VIGILANTE waits on combat");
  assert.equal(distant.mode, U6_AI.GRAZE, "six away is too far");
  const sleeper = creature({ id: 11, type: U6_OBJ_HORSE, x: 102, status: 0x04 });
  const held = creature({ id: 12, type: U6_OBJ_HORSE, x: 102, draggedUnder: true });
  store.creatures.push(sleeper, held);
  u6HueAndCryRuntime(store, { key: "thief", x: 100, y: 100, z: 0 });
  assert.deepEqual([sleeper.mode, held.mode], [U6_AI.GRAZE, U6_AI.GRAZE], "the sleeping and the dragged under hear nothing");
  store.creatures.splice(store.creatures.indexOf(sleeper), 2);

  // "No": the asking guard and those after the same offender turn on them.
  const asker = creature({ id: 9, mode: U6_AI.FINDPATH, arrest_of: "thief" });
  const other = creature({ id: 10, mode: U6_AI.ARREST, arrest_of: "someone else" });
  store.creatures.push(asker, other);
  assert.equal(u6ResistArrestRuntime(store, asker, "thief"), 2);
  assert.deepEqual([asker.mode, asker.alignment, near.mode, near.alignment], [U6_AI.ASSAULT, U6_ALIGNMENT.EVIL, U6_AI.ASSAULT, U6_ALIGNMENT.EVIL]);
  assert.equal(other.mode, U6_AI.ARREST);
  assert.deepEqual([asker.foe_of, near.foe_of, other.foe_of ?? null], ["thief", "thief", null], "multiplayer: they turn on the thief alone");
}

console.log("arrest_test: ok");
