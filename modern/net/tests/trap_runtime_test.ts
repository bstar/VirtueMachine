import assert from "node:assert/strict";
import { U6_NPC_STATUS, type U6ActorStatsRuntime } from "../../common/u6_actor_stats.ts";
import { u6ExplosionHitsRuntime, u6LooseHpRuntime, u6SeverityLineRuntime, u6SpringTrapRuntime, type ExplosionCellEntryRuntime } from "../trap_runtime.ts";

const stats = (hp: number, level = 6): U6ActorStatsRuntime => ({ str: 20, dex: 20, int: 20, hp, level, exp: 0, magic: 0, npc_status: 0x80, cursed: false, invisible: false });

// LooseHP (C_2337_12F5).
const hurt = stats(100);
assert.deepEqual(u6LooseHpRuntime(hurt, 30), { killed: false });
assert.equal(hurt.hp, 70);
const dying = stats(20);
assert.deepEqual(u6LooseHpRuntime(dying, 20), { killed: true }, "no more hit points than the damage kills");
assert.equal(dying.hp, 0);
assert.ok(dying.npc_status & U6_NPC_STATUS.DEAD);
assert.deepEqual(u6LooseHpRuntime(dying, 5), { killed: false }, "the dead do not die twice");
assert.deepEqual(u6LooseHpRuntime(stats(10), -1), { killed: false });

// COMBAT_displaySeverity (C_2337_198F): (hp << 2) / MaxHP with MaxHP = level * 30.
assert.equal(u6SeverityLineRuntime("Dupre", stats(180)), "", "unhurt prints nothing");
assert.equal(u6SeverityLineRuntime("Dupre", stats(139)), "Dupre barely wounded.");
assert.equal(u6SeverityLineRuntime("Dupre", stats(126)), "Dupre lightly wounded.");
assert.equal(u6SeverityLineRuntime("Dupre", stats(45)), "Dupre heavily wounded.");
assert.equal(u6SeverityLineRuntime("Dupre", stats(44)), "Dupre critical!");
assert.equal(u6SeverityLineRuntime("Dupre", stats(0)), "", "the dead print nothing");

// Explosion (C_2FC1_10D2): open ground reaches every cell the 16 missiles cross.
type Actor = { id: number };
const actorsAt = new Map<string, Actor[]>();
const place = (id: number, x: number, y: number) => {
  const actor = { id };
  actorsAt.set(`${x},${y}`, [...(actorsAt.get(`${x},${y}`) || []), actor]);
  return actor;
};
const centre = place(9, 10, 10);
const near = place(5, 11, 10);
const corner = place(2, 12, 11); // the end of the (2, 1) missile
const ring = place(7, 8, 9);
const missed = place(1, 12, 13); // three rows down: beyond every missile
const open = (x: number, y: number): readonly ExplosionCellEntryRuntime<Actor>[] => (actorsAt.get(`${x},${y}`) || []).map((actor) => ({ actor, nos: false }));
const world = { tileNos: () => false, tileWin: () => false, cellEntries: open, actorOrder: (a: Actor) => a.id };
assert.deepEqual(u6ExplosionHitsRuntime(10, 10, world), [corner, near, ring, centre], "path hits in actor order, then the centre");
assert.ok(!u6ExplosionHitsRuntime(10, 10, world).includes(missed));

// A wall at (11, 10) stops the missiles through it: (12, 10) and beyond are safe.
const beyond = place(3, 12, 10);
const walled = { ...world, tileNos: (x: number, y: number) => x === 11 && y === 10 };
const hitsWalled = u6ExplosionHitsRuntime(10, 10, walled);
assert.ok(!hitsWalled.includes(near), "nothing on a blocking tile is hit");
assert.ok(!hitsWalled.includes(beyond));
// A window next to the centre lets missiles through.
const windowed = { ...walled, tileWin: (x: number, y: number) => x === 11 && y === 10 };
assert.ok(u6ExplosionHitsRuntime(10, 10, windowed).includes(beyond));
// A blocking object stops a path after the actors before it in FindLoc order.
const blockedCell = { ...world, cellEntries: (x: number, y: number) => (x === 11 && y === 10 ? [...open(x, y), { actor: null, nos: true }] : open(x, y)) };
const hitsBlocked = u6ExplosionHitsRuntime(10, 10, blockedCell);
assert.ok(hitsBlocked.includes(near));
assert.ok(!hitsBlocked.includes(beyond));

// C_27A1_28A3: OSI_rand(0, 3) picks the trap, then OSI_rand(1, 20) per actor hurt.
const scripted = (...draws: number[]) => () => {
  const next = draws.shift();
  assert.notEqual(next, undefined, "no more draws than the original makes");
  return next as number;
};
const victim = { name: "Iolo", stats: stats(150) };
const other = { name: "Shamino", stats: stats(60, 2) };
const acid = u6SpringTrapRuntime({ rand: scripted(0, 7), victim, explosion: () => assert.fail("acid does not explode") });
assert.equal(acid.kind, "acid");
assert.deepEqual(acid.hits.map((h) => [h.actor.name, h.damage, h.severity]), [["Iolo", 7, "Iolo barely wounded."]]);
assert.equal(victim.stats.hp, 143);
const poison = u6SpringTrapRuntime({ rand: scripted(1), victim, explosion: () => [] });
assert.equal(poison.kind, "poison");
assert.ok(victim.stats.npc_status & U6_NPC_STATUS.POISONED);
const bomb = u6SpringTrapRuntime({ rand: scripted(2, 3, 20), victim, explosion: () => [victim, other] });
assert.deepEqual(bomb.hits.map((h) => [h.actor.name, h.damage, h.severity]), [["Iolo", 3, "Iolo barely wounded."], ["Shamino", 20, "Shamino lightly wounded."]]);
const gas = u6SpringTrapRuntime({ rand: scripted(3), victim, explosion: () => [other] });
assert.equal(gas.kind, "gas");
assert.ok(other.stats.npc_status & U6_NPC_STATUS.POISONED);

console.log("trap_runtime_test: ok");
