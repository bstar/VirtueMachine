import assert from "node:assert/strict";
import {
  isU6BreakableTypeRuntime, u6CellHasSurfaceRuntime, u6DropLandingRuntime, u6DropsIntoContainerRuntime
} from "../drop_landing_runtime.ts";

const at = (x: number, y: number) => ({ x, y });
const land = (over: Partial<Parameters<typeof u6DropLandingRuntime>[0]>) => u6DropLandingRuntime({
  type: 0x058, counted: false, actor: at(10, 10), drop: at(11, 10), top: null, surface: false, ...over
});

assert.equal(isU6BreakableTypeRuntime(0x053), true);
assert.equal(isU6BreakableTypeRuntime(0x1a1 | 0x400), true, "the type is the low 10 bits");
assert.equal(isU6BreakableTypeRuntime(0x058), false);

// C_27A1_00A9: open framed containers only, never one into another; not OBJ_039 or OBJ_153.
assert.equal(u6DropsIntoContainerRuntime({ type: 0x062, frame: 0 }, 0x058), true);
assert.equal(u6DropsIntoContainerRuntime({ type: 0x062, frame: 1 }, 0x058), false, "a closed chest");
assert.equal(u6DropsIntoContainerRuntime({ type: 0x063, frame: 3 }, 0x058), true, "any frame of an unframed container");
assert.equal(u6DropsIntoContainerRuntime({ type: 0x063, frame: 0 }, 0x0ba), false, "a framed container is never dropped in");
assert.equal(u6DropsIntoContainerRuntime({ type: 0x039, frame: 0 }, 0x058), false);
assert.equal(u6DropsIntoContainerRuntime({ type: 0x153, frame: 0 }, 0x058), false);
assert.equal(u6DropsIntoContainerRuntime(null, 0x058), false);

// C_27A1_1330: a surface counts only above anything impassable.
assert.equal(u6CellHasSurfaceRuntime([{ surface: false, impassable: false }, { surface: true, impassable: false }]), true);
assert.equal(u6CellHasSurfaceRuntime([{ surface: false, impassable: true }, { surface: true, impassable: false }]), false);
assert.equal(u6CellHasSurfaceRuntime([]), false);

// Thrown breakables break; set down next to the actor, they do not.
assert.deepEqual(land({ type: 0x053, drop: at(12, 10) }), { kind: "broke", action: "delete", lines: ["", "It broke!"] });
assert.deepEqual(land({ type: 0x053, drop: at(11, 11) }), { kind: "ground" });
assert.deepEqual(land({ type: 0x1a1, drop: at(10, 13) }), { kind: "broke", action: "frame", frame: 1, lines: ["", "It broke!"] });
assert.deepEqual(land({ type: 0x07b, drop: at(8, 8) }), { kind: "broke", action: "frame", frame: 2, lines: ["", "It broke!"] });
assert.equal((land({ type: 0x073, counted: true, drop: at(13, 10) }) as { action: string }).action, "remove");
// Breaking comes before the container: a thrown bottle breaks on an open chest.
assert.equal(land({ type: 0x053, drop: at(13, 10), top: { type: 0x062, frame: 0 } }).kind, "broke");

// Into an open container, unless it stands on a surface.
assert.deepEqual(land({ drop: at(13, 10), top: { type: 0x062, frame: 0 } }), { kind: "container" });
assert.deepEqual(land({ top: { type: 0x062, frame: 0 }, surface: true }), { kind: "ground" });
assert.deepEqual(land({}), { kind: "ground" });

console.log("drop_landing_runtime_test: ok");
